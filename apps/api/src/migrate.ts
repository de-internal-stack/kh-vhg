import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pool, tx, ROOT } from './db.ts';
export async function migrate() {
  await pool.query('create table if not exists schema_migrations(name text primary key, at timestamptz not null default now())');
  const done = new Set((await pool.query('select name from schema_migrations')).rows.map(r => r.name)); const dir = resolve(ROOT, 'apps/api/migrations');
  for (const f of readdirSync(dir).filter(f => f.endsWith('.sql')).sort()) if (!done.has(f)) { await tx(async q => { await q.query(readFileSync(join(dir, f), 'utf8')); await q.query('insert into schema_migrations(name) values($1)', [f]); }); console.log('migrated', f); }
}
if (import.meta.main) { await migrate(); await pool.end(); }
