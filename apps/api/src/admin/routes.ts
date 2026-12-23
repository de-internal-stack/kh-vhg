import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma, type Tx } from '../db.js';
import { requireRole, revokeAllSessions } from '../auth/session.js';
import { hashPassword, passwordPolicyError } from '../auth/password.js';
import { badRequest, conflict, notFound } from '../lib/errors.js';
import { audit } from '../audit.js';

export async function bumpSeq(tx: Tx, table: 'users' | 'purchase_orders', id: string) {
  await tx.$executeRawUnsafe(`UPDATE "${table}" SET seq = nextval('change_seq'), version = version + 1 WHERE id = $1`, id);
}

const roleEnum = z.enum(['admin', 'lead', 'qc', 'mer']);
const userCreate = z.object({
  id: z.string().regex(/^[a-z0-9_-]{2,40}$/).optional(),
  username: z.string().trim().toLowerCase().regex(/^[a-z0-9._-]{3,50}$/, 'Tên đăng nhập 3–50 ký tự: chữ thường, số, . _ -'),
  name: z.string().trim().min(1).max(100),
  role: roleEnum,
  initials: z.string().trim().min(1).max(3).optional(),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  org: z.string().trim().max(100).optional(),
  password: z.string(),
});
const userPatch = z.object({
  name: z.string().trim().min(1).max(100).optional(),
  role: roleEnum.optional(),
  initials: z.string().trim().min(1).max(3).optional(),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  org: z.string().trim().max(100).nullable().optional(),
  active: z.boolean().optional(),
  /** Remove the user's 2FA (lost phone); they must enrol again if their role requires it. */
  mfaReset: z.literal(true).optional(),
  password: z.string().optional(),
});

const initialsOf = (name: string) => name.split(/\s+/).filter(Boolean).map((w) => w[0]).join('').slice(-2).toUpperCase() || '?';

const attrSchema = z.object({ label: z.string().max(200), value: z.string().max(4000) });
const poSchema = z.object({
  product: z.string().trim().min(1).max(300),
  factory: z.string().trim().min(1).max(200),
  buyer: z.string().trim().min(1).max(200),
  etd: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  lines: z.array(z.object({
    code: z.string().trim().min(1).max(120),
    name: z.string().trim().min(1).max(300),
    qty: z.number().int().min(0),
    unit: z.string().trim().min(1).max(20),
    attrs: z.array(attrSchema).max(60).optional(),
  })).max(500),
  /** Every custom field from the PO source, in source order. Omitted = keep current. */
  customFields: z.array(attrSchema.extend({ details: z.array(attrSchema).max(60).optional() })).max(200).optional(),
  // Pentest O-7: only https links (zod .url() alone accepts javascript:, data:, …).
  sourceUrl: z.string().url().max(500).refine((u) => /^https:\/\//i.test(u), 'Đường dẫn nguồn phải bắt đầu bằng https://').nullable().optional(),
});

export async function upsertPurchaseOrder(tx: Tx, id: string, po: z.infer<typeof poSchema>) {
  const qty = po.lines.reduce((a, l) => a + l.qty, 0);
  const data = {
    product: po.product, factory: po.factory, buyer: po.buyer, etd: po.etd ? new Date(po.etd + 'T00:00:00Z') : null, qty, deletedAt: null,
    ...(po.customFields !== undefined ? { customFields: po.customFields } : {}),
    ...(po.sourceUrl !== undefined ? { sourceUrl: po.sourceUrl } : {}),
  };
  await tx.purchaseOrder.upsert({ where: { id }, create: { id, ...data }, update: data });
  await tx.poLine.deleteMany({ where: { poId: id } });
  if (po.lines.length) await tx.poLine.createMany({ data: po.lines.map((l, i) => ({ poId: id, no: i + 1, code: l.code, name: l.name, qty: l.qty, unit: l.unit, attrs: l.attrs ?? [] })) });
  await bumpSeq(tx, 'purchase_orders', id);
}

export async function adminRoutes(app: FastifyInstance) {
  app.get('/api/v1/admin/users', { schema: { tags: ['admin'] } }, async (req) => {
    requireRole(req, 'admin');
    const users = await prisma.user.findMany({
      orderBy: [{ role: 'asc' }, { name: 'asc' }],
      select: { id: true, username: true, name: true, role: true, initials: true, color: true, org: true, active: true, createdAt: true, mfaEnabled: true },
    });
    return { users };
  });

  app.post('/api/v1/admin/users', { schema: { tags: ['admin'] } }, async (req) => {
    const admin = requireRole(req, 'admin');
    const b = userCreate.safeParse(req.body);
    if (!b.success) throw badRequest(b.error.issues[0]?.message ?? 'Dữ liệu không hợp lệ');
    const pe = passwordPolicyError(b.data.password, b.data.username);
    if (pe) throw badRequest(pe);
    if (await prisma.user.findUnique({ where: { username: b.data.username } })) throw conflict('Tên đăng nhập đã tồn tại');
    const id = b.data.id ?? `${b.data.role}-${b.data.username}`.replace(/[^a-z0-9_-]/g, '-').slice(0, 40);
    if (await prisma.user.findUnique({ where: { id } })) throw conflict('Mã người dùng đã tồn tại');
    const u = await prisma.user.create({
      data: {
        id, username: b.data.username, name: b.data.name, role: b.data.role, initials: b.data.initials ?? initialsOf(b.data.name),
        color: b.data.color ?? '#6b7280', org: b.data.org, passwordHash: await hashPassword(b.data.password),
      },
    });
    await audit({ userId: admin.id, action: 'admin.user_create', entityType: 'users', entityId: u.id, detail: { role: u.role }, ip: req.ip });
    return { user: { id: u.id, username: u.username, name: u.name, role: u.role, active: u.active } };
  });

  app.patch('/api/v1/admin/users/:id', { schema: { tags: ['admin'] } }, async (req) => {
    const admin = requireRole(req, 'admin');
    const { id } = z.object({ id: z.string() }).parse(req.params);
    const b = userPatch.safeParse(req.body);
    if (!b.success) throw badRequest(b.error.issues[0]?.message ?? 'Dữ liệu không hợp lệ');
    const cur = await prisma.user.findUnique({ where: { id } });
    if (!cur) throw notFound();
    if (id === admin.id && (b.data.active === false || (b.data.role && b.data.role !== 'admin'))) throw badRequest('Không thể tự khoá hoặc tự hạ quyền tài khoản admin đang dùng');
    const { password, mfaReset, ...rest } = b.data;
    if (password !== undefined) {
      const pe = passwordPolicyError(password, cur.username);
      if (pe) throw badRequest(pe);
    }
    const scopeChange = (rest.role && rest.role !== cur.role) || rest.active === false;
    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id },
        data: {
          ...rest,
          ...(password !== undefined ? { passwordHash: await hashPassword(password), failedLogins: 0, lockedUntil: null } : {}),
          ...(scopeChange ? { authVersion: { increment: 1 } } : {}),
          ...(mfaReset ? { mfaEnabled: false, mfaSecret: null, mfaLastStep: null, mfaRecovery: [] } : {}),
        },
      });
      await bumpSeq(tx, 'users', id);
    });
    if (scopeChange || password !== undefined || mfaReset) await revokeAllSessions(id);
    await audit({ userId: admin.id, action: 'admin.user_update', entityType: 'users', entityId: id, detail: { fields: Object.keys(b.data).map((k) => (k === 'password' ? 'password(reset)' : k === 'mfaReset' ? 'mfa(reset)' : k)) }, ip: req.ip });
    return { ok: true };
  });

  /** Purchase orders: upsert from the PO source (Base Service integration / import). */
  app.put('/api/v1/admin/pos/:id', { schema: { tags: ['admin'], summary: 'Tạo/cập nhật PO và PO lines' } }, async (req) => {
    const u = requireRole(req, 'admin', 'lead');
    const { id } = z.object({ id: z.string().regex(/^[A-Za-z0-9._-]{1,80}$/) }).parse(req.params);
    const b = poSchema.safeParse(req.body);
    if (!b.success) throw badRequest(b.error.issues[0]?.message ?? 'Dữ liệu PO không hợp lệ');
    await prisma.$transaction((tx) => upsertPurchaseOrder(tx, id, b.data));
    await audit({ userId: u.id, action: 'po.upsert', entityType: 'pos', entityId: id, detail: { lines: b.data.lines.length }, ip: req.ip });
    return { ok: true };
  });

  /** Admin: sign a user out of every device (lost/stolen phone, suspected compromise) — VULN-16. */
  app.post('/api/v1/admin/users/:id/revoke-sessions', { schema: { tags: ['admin'] } }, async (req) => {
    const admin = requireRole(req, 'admin');
    const { id } = z.object({ id: z.string() }).parse(req.params);
    if (!(await prisma.user.findUnique({ where: { id } }))) throw notFound();
    const r = await prisma.session.updateMany({ where: { userId: id, revokedAt: null }, data: { revokedAt: new Date() } });
    await audit({ userId: admin.id, action: 'admin.sessions_revoked', entityType: 'users', entityId: id, detail: { count: r.count }, ip: req.ip });
    return { revoked: r.count };
  });

  app.get('/api/v1/admin/audit', { schema: { tags: ['admin'] } }, async (req) => {
    requireRole(req, 'admin');
    const q = z.object({ entityType: z.string().optional(), entityId: z.string().optional(), limit: z.coerce.number().int().min(1).max(500).default(100) }).parse(req.query);
    const rows = await prisma.auditLog.findMany({
      where: { entityType: q.entityType, entityId: q.entityId }, orderBy: { at: 'desc' }, take: q.limit,
    });
    return { entries: rows.map((r) => ({ ...r, id: r.id.toString() })) };
  });
}

export { poSchema };
