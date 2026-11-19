import path from 'node:path';
import { execSync } from 'node:child_process';
import type { FastifyInstance } from 'fastify';

const ROOT = path.resolve(__dirname, '..');
export const TEST_ENV = {
  DATABASE_URL: process.env.TEST_DATABASE_URL ?? 'postgresql://postgres@localhost:55432/vhgqc_test',
  NODE_ENV: 'test',
  STORAGE_DRIVER: 'fs',
  FS_STORAGE_DIR: path.resolve(ROOT, '../../.devdata/test-storage'),
  APP_ORIGIN: 'http://localhost',
  COOKIE_SECURE: 'false',
  ALLOW_DB_RESET: 'true',
  LOGIN_RATE_MAX: '1000',
  BASE_WEBHOOK_SECRET: 'test-webhook-secret-0123456789',
  ADMIN_PASSWORD: 'Admin@12345',
  DEMO_PASSWORD: 'Demo@12345',
  MFA_KEY: 'dGVzdC1tZmEta2V5LTAxMjM0NTY3ODlhYmNkZWZnaGk=', // 32 bytes, test only
};
// Run the same suite against S3/MinIO: TEST_STORAGE_DRIVER=s3 + S3_* variables.
if (process.env.TEST_STORAGE_DRIVER === 's3') TEST_ENV.STORAGE_DRIVER = 's3';
Object.assign(process.env, TEST_ENV);

let migrated = false;
/** `overrides` patch the loaded config, e.g. `{ NODE_ENV: 'production' }` to exercise production-only behaviour. */
export async function freshApp(overrides: Partial<import('../src/config.js').Config> = {}): Promise<FastifyInstance> {
  if (!migrated) {
    execSync('npx prisma migrate deploy', { cwd: ROOT, env: { ...process.env }, stdio: 'pipe' });
    migrated = true;
  }
  const { resetDemo } = await import('../src/scripts/reset-demo.js');
  await resetDemo();
  const { loadConfig } = await import('../src/config.js');
  const { createStorage } = await import('../src/storage/index.js');
  const { buildApp } = await import('../src/app.js');
  const cfg = { ...loadConfig(), ...overrides };
  const storage = createStorage(cfg);
  await storage.init();
  return buildApp(cfg, storage);
}

export interface Session { cookie: string; user: { id: string; role: string } }

export async function loginAs(app: FastifyInstance, username: string, password = 'Demo@12345'): Promise<Session> {
  const r = await app.inject({ method: 'POST', url: '/api/v1/auth/login', headers: { 'x-requested-with': 'vhg-qc' }, payload: { username, password } });
  if (r.statusCode !== 200) throw new Error(`login ${username}: ${r.statusCode} ${r.body}`);
  const c = r.cookies.find((x) => x.name === 'vhg_sid')!;
  return { cookie: `vhg_sid=${c.value}`, user: r.json().user };
}

export function call(app: FastifyInstance, s: Session | null, method: string, url: string, payload?: unknown, headers: Record<string, string> = {}) {
  return app.inject({
    method: method as 'GET', url, payload: payload as never,
    headers: { 'x-requested-with': 'vhg-qc', ...(s ? { cookie: s.cookie } : {}), ...headers },
  });
}

let n = 0;
export const mid = () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`;

export async function pullAll(app: FastifyInstance, s: Session) {
  const out = new Map<string, { version: number; data: Record<string, unknown> | null }>();
  let cursor = '0';
  let scopeKey = '';
  for (;;) {
    const r = (await call(app, s, 'GET', `/api/v1/sync/pull?cursor=${cursor}&limit=1000`)).json();
    for (const c of r.changes) out.set(`${c.collection}:${c.id}`, { version: c.version, data: c.data });
    cursor = r.cursor;
    scopeKey = r.scopeKey;
    if (!r.hasMore) break;
  }
  return { records: out, cursor, scopeKey };
}

export function multipart(fields: Record<string, string>, file?: { name: string; type: string; data: Buffer }) {
  const boundary = '----vhgtest' + Math.random().toString(16).slice(2);
  const parts: Buffer[] = [];
  for (const [k, v] of Object.entries(fields)) parts.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="${k}"\r\n\r\n${v}\r\n`));
  if (file) {
    parts.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${file.name}"\r\nContent-Type: ${file.type}\r\n\r\n`));
    parts.push(file.data, Buffer.from('\r\n'));
  }
  parts.push(Buffer.from(`--${boundary}--\r\n`));
  return { body: Buffer.concat(parts), contentType: `multipart/form-data; boundary=${boundary}` };
}
