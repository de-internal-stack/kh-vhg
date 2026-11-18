/**
 * Seed script — safe to run repeatedly (never overwrites existing data).
 *  1. Creates the initial admin (ADMIN_USERNAME / ADMIN_PASSWORD) if no active admin exists.
 *  2. If SEED_DEMO=true AND the database has no business records, loads the prototype demo
 *     dataset (prisma/seed-data/demo.json, extracted from vhg-qc.html). Demo users get
 *     DEMO_PASSWORD. Never enable SEED_DEMO in production.
 */
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { prisma } from '../db.js';
import { hashPassword, passwordPolicyError } from '../auth/password.js';
import { writeRow } from '../sync/push.js';
import { upsertPurchaseOrder } from '../admin/routes.js';
import type { Writable } from '../sync/collections.js';
import { Role } from '@prisma/client';

const here = path.dirname(fileURLToPath(import.meta.url));

export async function seedAdmin(username: string, password: string) {
  const existing = await prisma.user.findFirst({ where: { role: 'admin', active: true } });
  if (existing) return { created: false, id: existing.id };
  // Full policy in production; dev/test keep their documented demo credentials.
  const pe = process.env.NODE_ENV === 'production' ? passwordPolicyError(password, username) : password.length < 8 ? 'Mật khẩu tối thiểu 8 ký tự' : null;
  if (pe) throw new Error('ADMIN_PASSWORD: ' + pe);
  const u = await prisma.user.create({
    data: { id: 'admin', username: username.toLowerCase(), name: 'Administrator', role: 'admin', initials: 'AD', color: '#6b7280', passwordHash: await hashPassword(password) },
  });
  return { created: true, id: u.id };
}

interface Demo {
  DB: Record<string, unknown> & { shipExceptions?: Record<string, unknown> };
  POS: { id: string; product: string; factory: string; buyer: string; etd?: string; lines?: { code: string; name: string; qty: number; unit: string }[] }[];
  USERS: { id: string; name: string; role: Role; initials: string; color: string; org?: string }[];
}

export async function seedDemo(demoPassword: string, file = path.resolve(here, '../../prisma/seed-data/demo.json')) {
  if ((await prisma.inspection.count()) > 0) return { skipped: 'database already has inspections' };
  if (!existsSync(file)) throw new Error('Demo dataset not found: ' + file);
  const pe = demoPassword.length < 8 ? 'Mật khẩu tối thiểu 8 ký tự' : null; // demo data never loads in production
  if (pe) throw new Error('DEMO_PASSWORD: ' + pe);
  const demo = JSON.parse(readFileSync(file, 'utf8')) as Demo;
  // Optional subset: DEMO_INSPECTIONS=ID1,ID2,… keeps those inspections and only the
  // NCRs / CAPAs / notifications linked to them (users and POs are always loaded).
  const only = (process.env.DEMO_INSPECTIONS ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  if (only.length) {
    type R = Record<string, unknown>;
    const ins = (demo.DB.inspections as R[]).filter((i) => only.includes(String(i.id)));
    const ncrs = (demo.DB.ncrs as R[]).filter((n) => only.includes(String(n.inspId)));
    const ncrIds = new Set(ncrs.map((n) => String(n.id)));
    const capas = (demo.DB.capas as R[]).filter((c) => ncrIds.has(String(c.ncrId)));
    const notifications = (demo.DB.notifications as R[]).filter((n) => {
      const ref = n.ref as { kind?: string; id?: string } | undefined;
      return ref && (ref.kind === 'ncr' ? ncrIds.has(String(ref.id)) : only.includes(String(ref.id)));
    });
    demo.DB = { ...demo.DB, inspections: ins, ncrs, capas, notifications, loads: [], shipExceptions: {} };
  }
  const hash = await hashPassword(demoPassword);
  const counts: Record<string, number> = {};
  await prisma.$transaction(async (tx) => {
    for (const u of demo.USERS) {
      await tx.user.upsert({
        where: { id: u.id },
        create: { id: u.id, username: u.id.toLowerCase(), name: u.name, role: u.role, initials: u.initials, color: u.color, org: u.org ?? null, passwordHash: hash },
        update: {},
      });
    }
    for (const p of demo.POS) {
      await upsertPurchaseOrder(tx, p.id, { product: p.product, factory: p.factory, buyer: p.buyer, etd: p.etd ?? null, lines: p.lines ?? [] });
    }
    const colls: Writable[] = ['inspections', 'ncrs', 'capas', 'loads', 'notifications'];
    for (const c of colls) {
      const list = (demo.DB[c] as Record<string, unknown>[] | undefined) ?? [];
      for (const rec of list) {
        await writeRow(tx, c, String(rec.id), rec, {}, 1, 'system', true, false);
      }
      counts[c] = list.length;
    }
    const ship = demo.DB.shipExceptions ?? {};
    for (const [poId, v] of Object.entries(ship)) {
      await writeRow(tx, 'shipExceptions', poId, { ...(v as object), id: poId }, {}, 1, 'system', true, false);
    }
    counts.shipExceptions = Object.keys(ship).length;
  }, { timeout: 120000 });
  return { users: demo.USERS.length, pos: demo.POS.length, ...counts };
}

async function main() {
  const adminPw = process.env.ADMIN_PASSWORD ?? '';
  if (adminPw) console.log('admin:', await seedAdmin(process.env.ADMIN_USERNAME ?? 'admin', adminPw));
  else if (!(await prisma.user.findFirst({ where: { role: 'admin', active: true } }))) {
    console.error('No admin account exists. Set ADMIN_PASSWORD (and optionally ADMIN_USERNAME) and run the seed again.');
    process.exitCode = 1;
  }
  if (process.env.SEED_DEMO === 'true') {
    if (process.env.NODE_ENV === 'production') throw new Error('Refusing to load demo data with NODE_ENV=production');
    console.log('demo:', await seedDemo(process.env.DEMO_PASSWORD ?? ''));
  }
  await prisma.$disconnect();
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  main().catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
}
