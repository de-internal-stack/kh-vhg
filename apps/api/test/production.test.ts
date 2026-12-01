/** Production-mode behaviour (BUG-1): the UI must not rely on fields production strips from /api/health. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { freshApp, loginAs, call } from './setup.js';

let app: FastifyInstance;
beforeAll(async () => { app = await freshApp({ NODE_ENV: 'production' }); });
afterAll(async () => { await app.close(); });

describe('production config', () => {
  it('GET /api/health from a non-localhost client returns only {status}', async () => {
    const r = await app.inject({ method: 'GET', url: '/api/health', remoteAddress: '203.0.113.7' });
    expect(r.statusCode).toBe(200);
    expect(r.json()).toEqual({ status: 'ok' });
  });

  it('GET /api/health from the in-container healthcheck (localhost) keeps details', async () => {
    const r = await app.inject({ method: 'GET', url: '/api/health', remoteAddress: '127.0.0.1' });
    expect(r.json()).toMatchObject({ status: 'ok', db: true, storage: true, storageDriver: expect.any(String) });
  });

  it('pentest PT-11: behind a reverse proxy on the same host (socket = loopback), Internet clients get only {status}', async () => {
    const r = await app.inject({ method: 'GET', url: '/api/health', remoteAddress: '127.0.0.1', headers: { 'x-forwarded-for': '203.0.113.7' } });
    expect(r.json()).toEqual({ status: 'ok' });
  });

  it('GET /api/v1/admin/system gives admins storageDriver/db/storage', async () => {
    const admin = await loginAs(app, 'admin1');
    const r = await call(app, admin, 'GET', '/api/v1/admin/system');
    expect(r.statusCode).toBe(200);
    expect(r.json()).toMatchObject({ status: 'ok', db: true, storage: true, storageDriver: expect.any(String), mfaAvailable: expect.any(Boolean), mfaRequiredRoles: expect.any(Array) });
  });

  it('GET /api/v1/admin/system is 403 for non-admins', async () => {
    for (const u of ['lead1', 'qc1', 'merch1']) {
      const s = await loginAs(app, u);
      expect((await call(app, s, 'GET', '/api/v1/admin/system')).statusCode, u).toBe(403);
    }
  });
});
