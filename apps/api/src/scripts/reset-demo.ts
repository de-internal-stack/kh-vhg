/**
 * TEST/DEV ONLY: wipe all business data and reload the demo dataset.
 * Refuses to run unless ALLOW_DB_RESET=true and NODE_ENV !== 'production'.
 */
import { prisma } from '../db.js';
import { seedAdmin, seedDemo } from './seed.js';
import { mkdir, rm } from 'node:fs/promises';

export async function resetDemo() {
  if (process.env.ALLOW_DB_RESET !== 'true' || process.env.NODE_ENV === 'production') {
    throw new Error('reset-demo refused: set ALLOW_DB_RESET=true (never in production)');
  }
  // Only throw-away databases may be wiped: the name must end in _test, _qa or _e2e.
  // (2026-11-18: an E2E run without DATABASE_URL wiped the dev database `vhgqc`.)
  const [{ db }] = await prisma.$queryRawUnsafe<{ db: string }[]>('SELECT current_database() AS db');
  if (!/_(test|qa|e2e)$/.test(db)) {
    throw new Error(`reset-demo refused: "${db}" is not a disposable database (name must end in _test, _qa or _e2e)`);
  }
  await prisma.$executeRawUnsafe(`TRUNCATE webhook_events, inspections, ncrs, capas, container_loads, notifications, ship_exceptions, attachments,
    processed_mutations, sync_conflicts, audit_logs, sessions, po_lines, purchase_orders, users CASCADE`);
  if (process.env.STORAGE_DRIVER !== 's3' && process.env.FS_STORAGE_DIR) { await rm(process.env.FS_STORAGE_DIR, { recursive: true, force: true }); await mkdir(process.env.FS_STORAGE_DIR, { recursive: true }); }
  await seedAdmin(process.env.ADMIN_USERNAME ?? 'admin', process.env.ADMIN_PASSWORD ?? 'Admin@12345');
  return seedDemo(process.env.DEMO_PASSWORD ?? 'Demo@12345');
}

if (process.argv[1]?.includes('reset-demo')) {
  resetDemo()
    .then((r) => console.log('reset:', JSON.stringify(r)))
    .catch((e) => {
      console.error(e.message);
      process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
}
