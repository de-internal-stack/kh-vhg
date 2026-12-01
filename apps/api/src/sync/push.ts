import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma, type Tx } from '../db.js';
import type { AuthUser } from '../auth/session.js';
import { audit } from '../audit.js';
import { COLLECTIONS, ID_RE, columnValue, isWritable, type Writable } from './collections.js';
import { RuleError, assertNoInlineBinary, assertSafeUrls, authorizeMutation } from './rules.js';
import { canViewEntity } from '../attachments/access.js';
import { canViewRecord } from './pull.js';

const isOpsUser = (u: AuthUser) => u.role === 'admin' || u.role === 'lead';

const NOTIF_REF: Record<string, string> = { insp: 'inspections', ncr: 'ncrs' };
/**
 * VULN-06: a QC/Merchandiser may only notify people about a record that both sender and recipient
 * can see (prototype: notify(inspTargets/ncrTargets, …)). Prevents spoofed notices to arbitrary users.
 * Lead/Admin notifications (assignments, ship exceptions, …) are unrestricted.
 */
async function assertNotificationAllowed(tx: Tx, user: AuthUser, after: Record<string, unknown>) {
  if (isOpsUser(user)) return;
  if (typeof after.text !== 'string' || after.text.length > 500) throw new RuleError('invalid', 'Nội dung thông báo không hợp lệ');
  const ref = after.ref as { kind?: unknown; id?: unknown } | undefined;
  const coll = NOTIF_REF[String(ref?.kind)];
  if (!coll || typeof ref?.id !== 'string') throw new RuleError('forbidden', 'Thông báo phải gắn với phiếu/NCR');
  if (!(await canViewRecord(tx, user, coll, ref.id))) throw new RuleError('forbidden', 'Bạn không có quyền với bản ghi được thông báo');
  const to = await tx.user.findUnique({ where: { id: String(after.to) }, select: { id: true, role: true, active: true } });
  if (!to?.active) throw new RuleError('invalid', 'Người nhận không tồn tại');
  if (!(await canViewRecord(tx, { ...user, id: to.id, role: to.role }, coll, ref.id))) throw new RuleError('forbidden', 'Người nhận không liên quan đến bản ghi này');
}

/**
 * Pentest PT-08: an NCR raised by a QC must hang off an inspection that QC can see, and its PO must be
 * that inspection's PO (prototype: createNCRFromItem uses inspId=<inspection>, poId=<inspection PO>).
 */
async function assertNcrRefs(tx: Tx, user: AuthUser, after: Record<string, unknown>) {
  const inspId = String(after.inspId ?? '');
  if (!(await canViewRecord(tx, user, 'inspections', inspId))) throw new RuleError('forbidden', 'Không được tạo NCR cho phiếu ngoài phạm vi của bạn');
  const rows = await tx.$queryRawUnsafe<{ po_id: string; po_ids: string[] }[]>(
    `SELECT po_id, po_ids FROM inspections WHERE id = $1 AND deleted_at IS NULL`, inspId,
  );
  const insp = rows[0];
  if (!insp) throw new RuleError('invalid', 'Phiếu kiểm tra không tồn tại');
  const pos = new Set([insp.po_id, ...(insp.po_ids ?? [])]);
  if (after.poId != null && !pos.has(String(after.poId))) throw new RuleError('invalid', 'PO của NCR phải là PO của phiếu kiểm tra');
}

/**
 * Photos newly referenced by a record must belong to that record or to a record the user may see.
 * Otherwise a user could reference a foreign photo URL in their own NCR and gain access to it
 * (the file route lets NCR viewers see photos the NCR reuses). Unknown ids are allowed: offline
 * clients push the record before the photo upload, and that upload is access-checked itself.
 */
async function assertAttachmentRefs(tx: Tx, user: AuthUser, coll: string, id: string, before: Record<string, unknown> | null, after: Record<string, unknown>) {
  if (isOpsUser(user)) return;
  const had = new Set(referencedAttachments(before));
  const added = referencedAttachments(after).filter((a) => !had.has(a));
  if (!added.length) return;
  const rows = await tx.$queryRawUnsafe<{ id: string; entity_type: string; entity_id: string }[]>(
    `SELECT id::text AS id, entity_type, entity_id FROM attachments WHERE id::text = ANY($1::text[]) AND deleted_at IS NULL`, added,
  );
  for (const r of rows) {
    if (r.entity_type === coll && r.entity_id === id) continue;
    if ((await canViewEntity(user, r.entity_type, r.entity_id)) !== 'ok') throw new RuleError('forbidden', 'Không được gắn ảnh của bản ghi khác mà bạn không có quyền xem');
  }
}

export const mutationSchema = z.object({
  mutationId: z.string().uuid(),
  collection: z.string(),
  id: z.string().regex(ID_RE),
  op: z.enum(['upsert', 'delete']),
  baseVersion: z.number().int().min(0),
  /** Top-level fields the client changed relative to baseVersion (all keys for a new record). */
  fields: z.array(z.string().max(80)).max(200).optional(),
  data: z.record(z.string(), z.unknown()).optional(),
});
export type Mutation = z.infer<typeof mutationSchema>;

export type MutationResult =
  | { mutationId: string; status: 'applied'; version: number; data: Record<string, unknown> | null; deleted: boolean }
  | { mutationId: string; status: 'conflict'; conflictId: string; fields: string[]; serverVersion: number; serverData: Record<string, unknown> | null; serverDeleted: boolean }
  | { mutationId: string; status: 'rejected'; code: string; message: string };

type Row = { id: string; payload: Record<string, unknown>; version: number; field_versions: Record<string, number>; deleted_at: Date | null };

const ATT_RE = /\/files\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/g;
export function referencedAttachments(payload: unknown): string[] {
  return [...new Set([...JSON.stringify(payload ?? null).matchAll(ATT_RE)].map((m) => m[1]))];
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

async function lockRow(tx: Tx, table: string, id: string): Promise<Row | null> {
  const rows = await tx.$queryRawUnsafe<Row[]>(
    `SELECT id, payload, version, field_versions, deleted_at FROM "${table}" WHERE id = $1 FOR UPDATE`, id,
  );
  return rows[0] ?? null;
}

export async function writeRow(tx: Tx, coll: Writable, id: string, payload: Record<string, unknown> | null, fv: Record<string, number>, version: number, userId: string, insert: boolean, deleted: boolean) {
  const def = COLLECTIONS[coll];
  const p = payload ?? {};
  const colNames = def.columns.map((c) => c.column);
  const colVals = def.columns.map((c) => columnValue(c, p));
  if (insert) {
    const names = ['id', 'payload', 'field_versions', 'version', 'updated_by', 'deleted_at', ...colNames].map((n) => `"${n}"`).join(',');
    const ph = ['$1', '$2::jsonb', '$3::jsonb', '$4', '$5', '$6', ...colNames.map((_, i) => `$${i + 7}`)].join(',');
    await tx.$executeRawUnsafe(`INSERT INTO "${def.table}" (${names}) VALUES (${ph})`, id, JSON.stringify(p), JSON.stringify(fv), version, userId, deleted ? new Date() : null, ...colVals);
  } else {
    const sets = colNames.map((n, i) => `"${n}" = $${i + 7}`);
    await tx.$executeRawUnsafe(
      `UPDATE "${def.table}" SET payload = $2::jsonb, field_versions = $3::jsonb, version = $4, updated_by = $5, deleted_at = $6,
        seq = nextval('change_seq'), updated_at = now()${sets.length ? ', ' + sets.join(', ') : ''} WHERE id = $1`,
      id, JSON.stringify(p), JSON.stringify(fv), version, userId, deleted ? new Date() : null, ...colVals,
    );
  }
}

/** Mark attachments of this record as (un)referenced so orphan GC can reclaim removed photos. */
async function reconcileAttachments(tx: Tx, coll: string, id: string, payload: Record<string, unknown> | null) {
  const refs = referencedAttachments(payload);
  await tx.$executeRawUnsafe(
    `UPDATE attachments SET unreferenced_at = CASE WHEN id::text = ANY($3::text[]) THEN NULL ELSE COALESCE(unreferenced_at, now()) END
     WHERE entity_type = $1 AND entity_id = $2 AND deleted_at IS NULL`,
    coll, id, refs,
  );
}

async function applyOne(user: AuthUser, m: Mutation, ip?: string): Promise<MutationResult> {
  if (!isWritable(m.collection)) return { mutationId: m.mutationId, status: 'rejected', code: 'invalid', message: 'Collection không hợp lệ' };
  const coll = m.collection;
  const def = COLLECTIONS[coll];

  return prisma.$transaction(async (tx) => {
    // Idempotency: a retried mutation returns the original outcome.
    const done = await tx.processedMutation.findUnique({ where: { mutationId: m.mutationId } });
    if (done) {
      // A mutationId belongs to the user who first sent it; never replay someone else's outcome.
      if (done.userId !== user.id) return { mutationId: m.mutationId, status: 'rejected', code: 'invalid', message: 'mutationId đã được sử dụng' } as MutationResult;
      return done.result as unknown as MutationResult;
    }

    const cur = await lockRow(tx, def.table, m.id);
    // Scope check BEFORE any answer that could carry server data (conflict payloads, stored conflicts).
    // Existing rows (live or deleted) outside the user's visible scope are indistinguishable from
    // "forbidden" — no payload, no stored conflict.
    if (cur && !(await canViewRecord(tx, user, coll, m.id))) {
      await audit({ userId: user.id, action: 'sync.rejected', entityType: coll, entityId: m.id, detail: { code: 'forbidden', reason: 'out_of_scope', op: m.op }, ip }, tx);
      const r: MutationResult = { mutationId: m.mutationId, status: 'rejected', code: 'forbidden', message: 'Bạn không có quyền thực hiện thao tác này' };
      await tx.processedMutation.create({ data: { mutationId: m.mutationId, userId: user.id, result: r as unknown as Prisma.InputJsonValue } });
      return r;
    }
    const curPayload = cur && !cur.deleted_at ? cur.payload : null;
    const fv = { ...(cur?.field_versions ?? {}) };
    const fields = m.fields ?? Object.keys(m.data ?? {});

    // ── conflict detection (field-level) ──
    if (cur && cur.version !== m.baseVersion) {
      const deletedOnServer = !!cur.deleted_at;
      const clash = deletedOnServer
        ? ['*deleted*']
        : m.op === 'delete'
          ? ['*']
          : m.baseVersion === 0
            ? fields.filter((f) => !same(cur.payload[f], m.data?.[f])) // both created same id
            : fields.filter((f) => (fv[f] ?? 0) > m.baseVersion);
      if (clash.length) {
        const c = await tx.syncConflict.create({
          data: {
            userId: user.id, collection: coll, entityId: m.id, baseVersion: m.baseVersion, serverVersion: cur.version, fields: clash,
            clientPayload: (m.data ?? {}) as Prisma.InputJsonValue, serverPayload: cur.payload as Prisma.InputJsonValue,
          },
        });
        const r: MutationResult = { mutationId: m.mutationId, status: 'conflict', conflictId: c.id, fields: clash, serverVersion: cur.version, serverData: curPayload, serverDeleted: deletedOnServer };
        await tx.processedMutation.create({ data: { mutationId: m.mutationId, userId: user.id, result: r as unknown as Prisma.InputJsonValue } });
        return r;
      }
    }

    // ── compute merged payload ──
    let after: Record<string, unknown> | null = null;
    let changed: string[] = [];
    if (m.op === 'upsert') {
      if (!m.data) return { mutationId: m.mutationId, status: 'rejected', code: 'invalid', message: 'Thiếu dữ liệu' } as MutationResult;
      after = { ...(curPayload ?? {}) };
      for (const f of fields) {
        if (f in m.data) after[f] = m.data[f];
        else delete after[f];
      }
      after.id = m.id;
      changed = curPayload ? Object.keys({ ...curPayload, ...after }).filter((k) => !same(curPayload[k], after![k])) : Object.keys(after);
    } else {
      if (!curPayload) {
        const r: MutationResult = { mutationId: m.mutationId, status: 'applied', version: cur?.version ?? 0, data: null, deleted: true };
        await tx.processedMutation.create({ data: { mutationId: m.mutationId, userId: user.id, result: r as unknown as Prisma.InputJsonValue } });
        return r;
      }
      changed = ['*'];
    }

    try {
      // A record deleted on the server cannot be re-created under the same id by non-ops users
      // (it would otherwise pass as a brand-new record: `before` is null for tombstones).
      if (cur?.deleted_at && m.op === 'upsert' && !isOpsUser(user)) throw new RuleError('forbidden', 'Bản ghi đã bị xoá — không thể tạo lại');
      authorizeMutation({ user, collection: coll, op: m.op, before: curPayload, after, changed });
      if (after) {
        await assertAttachmentRefs(tx, user, coll, m.id, curPayload, after);
        if (coll === 'notifications' && !curPayload) await assertNotificationAllowed(tx, user, after);
        if (coll === 'ncrs' && !curPayload && !isOpsUser(user)) await assertNcrRefs(tx, user, after);
        assertNoInlineBinary(after);
        assertSafeUrls(after);
        for (const c of def.columns) if (c.required && columnValue(c, after) == null) throw new RuleError('invalid', `Thiếu trường bắt buộc: ${c.column}`);
      }
    } catch (e) {
      if (e instanceof RuleError) {
        await audit({ userId: user.id, action: `sync.rejected`, entityType: coll, entityId: m.id, detail: { code: e.code, message: e.message, changed }, ip }, tx);
        const r: MutationResult = { mutationId: m.mutationId, status: 'rejected', code: e.code, message: e.message };
        await tx.processedMutation.create({ data: { mutationId: m.mutationId, userId: user.id, result: r as unknown as Prisma.InputJsonValue } });
        return r;
      }
      throw e;
    }

    // Server-stamped workflow timestamps (client clocks are untrusted for approvals).
    if (after && coll === 'inspections' && curPayload && curPayload.status !== after.status && after.status === 'approved') {
      after.approvedAt = new Date().toISOString();
      after.approvedBy = user.id; // pentest PT-05: who approved is recorded by the server, not the client
      for (const f of ['approvedAt', 'approvedBy']) if (!changed.includes(f)) changed.push(f);
    }

    const newVersion = (cur?.version ?? 0) + 1;
    if (changed.length === 0 && cur && !cur.deleted_at) {
      const r: MutationResult = { mutationId: m.mutationId, status: 'applied', version: cur.version, data: curPayload, deleted: false };
      await tx.processedMutation.create({ data: { mutationId: m.mutationId, userId: user.id, result: r as unknown as Prisma.InputJsonValue } });
      return r;
    }
    for (const f of changed) fv[f] = newVersion;
    try {
      await writeRow(tx, coll, m.id, m.op === 'delete' ? curPayload : after, fv, newVersion, user.id, !cur, m.op === 'delete');
    } catch (e) {
      const msg = (e as Error).message ?? '';
      if (/foreign key|violates check constraint/i.test(msg)) {
        throw new RuleError('invalid', /foreign key/i.test(msg) ? 'Dữ liệu tham chiếu (PO/người dùng) không tồn tại' : 'Dữ liệu không hợp lệ');
      }
      throw e;
    }
    await reconcileAttachments(tx, coll, m.id, m.op === 'delete' ? null : after);
    await audit({
      userId: user.id, action: `${coll}.${m.op === 'delete' ? 'delete' : cur ? 'update' : 'create'}`, entityType: coll, entityId: m.id,
      detail: { fields: changed.slice(0, 50), version: newVersion, ...(curPayload?.status !== after?.status ? { status: [curPayload?.status ?? null, after?.status ?? null] } : {}) },
      ip,
    }, tx);
    const r: MutationResult = { mutationId: m.mutationId, status: 'applied', version: newVersion, data: m.op === 'delete' ? null : after, deleted: m.op === 'delete' };
    await tx.processedMutation.create({ data: { mutationId: m.mutationId, userId: user.id, result: r as unknown as Prisma.InputJsonValue } });
    return r;
  }, { timeout: 20000 }).catch(async (e: unknown) => {
    if (e instanceof RuleError) return { mutationId: m.mutationId, status: 'rejected', code: e.code, message: e.message } as MutationResult;
    throw e;
  });
}

/** Mutations are applied in order; each in its own transaction so one failure doesn't block the rest. */
export async function applyMutations(user: AuthUser, mutations: Mutation[], ip?: string): Promise<MutationResult[]> {
  const out: MutationResult[] = [];
  for (const m of mutations) out.push(await applyOne(user, m, ip));
  return out;
}
