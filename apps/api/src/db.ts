import pg from 'pg';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
export const ROOT = resolve(import.meta.dirname, '../../..');
if (existsSync(resolve(ROOT, '.env'))) process.loadEnvFile(resolve(ROOT, '.env'));
pg.types.setTypeParser(1082, v => v);               // date → 'YYYY-MM-DD'
pg.types.setTypeParser(1700, v => Number(v));       // numeric
pg.types.setTypeParser(20, v => Number(v));         // bigint
if (!process.env.DATABASE_URL) throw new Error('Thiếu DATABASE_URL (chạy: npm run db:start)');
export const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: Number(process.env.DB_POOL ?? 10) });
export type Q = { query: (text: string, params?: any[]) => Promise<pg.QueryResult<any>> };
export const rows = async (q: Q, text: string, params?: any[]) => (await q.query(text, params)).rows;
export const one = async (q: Q, text: string, params?: any[]) => (await q.query(text, params)).rows[0] ?? null;
export async function tx<T>(fn: (q: pg.PoolClient) => Promise<T>): Promise<T> {
  const c = await pool.connect();
  try { await c.query('begin'); const r = await fn(c); await c.query('commit'); return r; }
  catch (e) { await c.query('rollback').catch(() => {}); throw e; } finally { c.release(); }
}
export const J = (v: any) => JSON.stringify(v ?? null);
