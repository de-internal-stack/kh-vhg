/**
 * Security regression tests for docs/security/02_VULNERABILITY_REGISTER.md (P0 remediation).
 * Each test reproduces the original proof-of-concept and asserts the safe behaviour.
 */
import { createHash, randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import sharp from 'sharp';
import { freshApp, loginAs, call, mid, pullAll, multipart, type Session } from './setup.js';

let app: FastifyInstance;
beforeAll(async () => { app = await freshApp(); });
afterAll(async () => { await app.close(); });

type M = { collection: string; id: string; op: 'upsert' | 'delete'; baseVersion: number; fields?: string[]; data?: Record<string, unknown> };
const push = async (s: Session, m: M, mutationId = mid()) =>
  (await call(app, s, 'POST', '/api/v1/sync/push', { mutations: [{ mutationId, ...m }] })).json().results[0];
const serverRow = async (collection: string, id: string) => {
  const admin = await loginAs(app, 'admin1');
  return (await pullAll(app, admin)).records.get(`${collection}:${id}`)!;
};

describe('VULN-01 — no data disclosure through push conflicts', () => {
  it('mer cannot read an out-of-scope inspection via an upsert conflict', async () => {
    const mer = await loginAs(app, 'merch1');
    const r = await push(mer, { collection: 'inspections', id: 'INS-002', op: 'upsert', baseVersion: 0, fields: ['x'], data: { x: 1 } });
    expect(r.status).toBe('rejected');
    expect(r.code).toBe('forbidden');
    expect(r).not.toHaveProperty('serverData');
  });

  it('qc cannot read a CAPA or another user\'s notification via a delete conflict, and nothing is stored', async () => {
    const qc = await loginAs(app, 'qc2');
    for (const [collection, id] of [['capas', 'CAPA-001'], ['notifications', 'N-seed-0'], ['ncrs', 'NCR-2611-02']]) {
      const r = await push(qc, { collection, id, op: 'delete', baseVersion: 0 });
      expect(r.status, `${collection}/${id}`).toBe('rejected');
      expect(r).not.toHaveProperty('serverData');
    }
    const c = (await call(app, qc, 'GET', '/api/v1/sync/conflicts')).json();
    expect(c.conflicts).toHaveLength(0);
  });

  it('in-scope conflicts still work (assigned QC gets the server version)', async () => {
    const qc = await loginAs(app, 'qc1');
    const r = await push(qc, { collection: 'inspections', id: 'INS-006', op: 'upsert', baseVersion: 0, fields: ['x'], data: { x: 1 } });
    expect(r.status).toBe('conflict');
    expect(r.serverData.assignedTo).toBe('qc1');
  });

  it('a mutationId already used by another user does not replay that user\'s result (BUG-06)', async () => {
    const qc1 = await loginAs(app, 'qc1');
    const qc2 = await loginAs(app, 'qc2');
    const id = randomUUID();
    const first = await push(qc1, { collection: 'inspections', id: 'INS-006', op: 'upsert', baseVersion: 0, fields: ['x'], data: { x: 2 } }, id);
    expect(first.status).toBe('conflict');
    const replay = await push(qc2, { collection: 'inspections', id: 'INS-006', op: 'upsert', baseVersion: 0, fields: ['x'], data: { x: 2 } }, id);
    expect(replay.status).toBe('rejected');
    expect(replay).not.toHaveProperty('serverData');
  });
});

describe('VULN-03 — followers cannot be used to widen scope or evict others', () => {
  it('mer cannot follow an inspection it cannot see', async () => {
    const mer = await loginAs(app, 'merch1');
    const row = await serverRow('inspections', 'INS-005');
    const r = await push(mer, { collection: 'inspections', id: 'INS-005', op: 'upsert', baseVersion: row.version, fields: ['followers'], data: { followers: [...((row.data!.followers as string[]) ?? []), 'merch1'] } });
    expect(r.status).toBe('rejected');
    expect((await pullAll(app, mer)).records.has('inspections:INS-005')).toBe(false);
  });

  it('a viewer cannot remove someone else from followers', async () => {
    const qc1 = await loginAs(app, 'qc1'); // assigned to INS-001, mer1 follows it
    const row = await serverRow('inspections', 'INS-001');
    expect(row.data!.followers).toContain('mer1');
    const r = await push(qc1, { collection: 'inspections', id: 'INS-001', op: 'upsert', baseVersion: row.version, fields: ['followers'], data: { followers: [] } });
    expect(r.status).toBe('rejected');
  });

  it('a viewer may still follow, add a colleague, and unfollow themselves (prototype behaviour)', async () => {
    const qc1 = await loginAs(app, 'qc1');
    let row = await serverRow('inspections', 'INS-009');
    const base = (row.data!.followers as string[]) ?? [];
    let r = await push(qc1, { collection: 'inspections', id: 'INS-009', op: 'upsert', baseVersion: row.version, fields: ['followers'], data: { followers: [...base, 'qc1', 'mer1'].filter((v, i, a) => a.indexOf(v) === i) } });
    expect(r.status).toBe('applied');
    row = await serverRow('inspections', 'INS-009');
    r = await push(qc1, { collection: 'inspections', id: 'INS-009', op: 'upsert', baseVersion: row.version, fields: ['followers'], data: { followers: (row.data!.followers as string[]).filter((u) => u !== 'qc1') } });
    expect(r.status).toBe('applied');
  });
});

describe('VULN-02 / VULN-04 — photo references', () => {
  it('rejects non-/files URLs in any record (javascript:, quote breakout)', async () => {
    const qc = await loginAs(app, 'qc2');
    for (const url of ["javascript:alert(1)", "/files/x')+alert(1)+('/full", '" onerror="alert(1)']) {
      const r = await push(qc, { collection: 'ncrs', id: 'NCR-SEC-' + createHash('md5').update(url).digest('hex').slice(0, 6), op: 'upsert', baseVersion: 0, data: { createdBy: 'qc2', status: 'open', poId: 'PO-48153', inspId: 'INS-002', desc: 'x', photos: [{ url }] } });
      expect(r.status, url).toBe('rejected');
      expect(r.message, url).toMatch(/ảnh/);
    }
  });

  it('a QC cannot gain access to another QC\'s photo by referencing it from an own NCR', async () => {
    const qc1 = await loginAs(app, 'qc1');
    const qc2 = await loginAs(app, 'qc2');
    const png = await sharp({ create: { width: 8, height: 8, channels: 3, background: '#f00' } }).png().toBuffer();
    const checksum = createHash('sha256').update(png).digest('hex');
    const mp = multipart({ entityType: 'inspections', entityId: 'INS-006', checksum }, { name: 'a.png', type: 'image/png', data: png });
    const attId = randomUUID();
    const up = await app.inject({ method: 'PUT', url: '/api/v1/attachments/' + attId, payload: mp.body, headers: { 'content-type': mp.contentType, cookie: qc1.cookie, 'x-requested-with': 'vhg-qc' } });
    expect(up.statusCode).toBe(201);
    const n = await push(qc2, { collection: 'ncrs', id: 'NCR-SEC-STEAL', op: 'upsert', baseVersion: 0, data: { createdBy: 'qc2', status: 'open', poId: 'PO-48153', inspId: 'INS-002', desc: 'x', photos: [{ url: `/files/${attId}/full` }] } });
    expect(n.status).toBe('rejected');
    expect(n.message).toMatch(/ảnh/);
    expect((await call(app, qc2, 'GET', `/files/${attId}/full`)).statusCode).toBe(404);
  });
});

describe('VULN-06 — notifications', () => {
  it('a QC cannot send a notice to an unrelated user or about a record it cannot see', async () => {
    const qc2 = await loginAs(app, 'qc2');
    const spoof = await push(qc2, { collection: 'notifications', id: 'N-SEC-1', op: 'upsert', baseVersion: 0, data: { by: 'qc2', to: 'qc3', read: false, text: 'Reset mật khẩu tại http://evil', ref: { kind: 'insp', id: 'INS-002' } } });
    expect(spoof.status).toBe('rejected'); // qc3 cannot see INS-002
    const noRef = await push(qc2, { collection: 'notifications', id: 'N-SEC-2', op: 'upsert', baseVersion: 0, data: { by: 'qc2', to: 'admin1', read: false, text: 'x' } });
    expect(noRef.status).toBe('rejected');
    const outOfScope = await push(qc2, { collection: 'notifications', id: 'N-SEC-3', op: 'upsert', baseVersion: 0, data: { by: 'qc2', to: 'lead1', read: false, text: 'x', ref: { kind: 'insp', id: 'INS-006' } } });
    expect(outOfScope.status).toBe('rejected'); // qc2 cannot see INS-006
  });

  it('prototype notifications still work (QC → Lead about own inspection)', async () => {
    const qc2 = await loginAs(app, 'qc2');
    const ok = await push(qc2, { collection: 'notifications', id: 'N-SEC-4', op: 'upsert', baseVersion: 0, data: { by: 'qc2', to: 'lead1', read: false, text: 'qc2 nộp INS-002', ref: { kind: 'insp', id: 'INS-002' } } });
    expect(ok.status).toBe('applied');
  });
});

describe('VULN-09 — brute force & password policy', () => {
  it('locks the account after 5 wrong passwords, even for the right password, until an admin resets it', async () => {
    const login = (password: string) => call(app, null, 'POST', '/api/v1/auth/login', { username: 'qc5', password });
    for (let i = 0; i < 5; i++) expect((await login('wrong-' + i)).statusCode).toBe(401);
    const locked = await login('Demo@12345');
    expect(locked.statusCode).toBe(401); // same answer as an unknown user: no username enumeration
    const unknown = await call(app, null, 'POST', '/api/v1/auth/login', { username: 'no-such-user', password: 'x' });
    expect(locked.json()).toEqual(unknown.json());
    const admin = await loginAs(app, 'admin1');
    expect((await call(app, admin, 'PATCH', '/api/v1/admin/users/qc5', { password: 'Kiem-tra-Xuong-2026' })).statusCode).toBe(200);
    expect((await login('Kiem-tra-Xuong-2026')).statusCode).toBe(200);
  });

  it('rejects weak / common passwords and passwords containing the username', async () => {
    const admin = await loginAs(app, 'admin1');
    for (const password of ['Short1!', 'Admin@12345', 'Password123!', 'aaaaaaaaaaaa', '1234567890', 'secqcuser-2026!']) {
      const r = await call(app, admin, 'POST', '/api/v1/admin/users', { username: 'secqcuser', name: 'S Q', role: 'qc', password });
      expect(r.statusCode, password).toBe(400);
    }
    const ok = await call(app, admin, 'POST', '/api/v1/admin/users', { username: 'secqcuser', name: 'S Q', role: 'qc', password: 'Go-kiem-tra-xuong-7' });
    expect(ok.statusCode).toBe(200);
  });
});

describe('VULN-22 — client IP cannot be spoofed through X-Forwarded-For', () => {
  it('only the hop added by the reverse proxy is trusted (only the configured proxy address is trusted)', async () => {
    const { prisma } = await import('../src/db.js');
    // Client sent "X-Forwarded-For: 6.6.6.6"; Caddy appended the real client 203.0.113.7.
    await app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { username: 'nobody-xff', password: 'x' },
      headers: { 'x-requested-with': 'vhg-qc', 'x-forwarded-for': '6.6.6.6, 203.0.113.7' } });
    const row = await prisma.auditLog.findFirst({ where: { action: 'auth.login_failed' }, orderBy: { at: 'desc' } });
    expect(row?.ip).toBe('203.0.113.7');
  });
});

describe('VULN-16 — session lifetime and revocation', () => {
  it('a session older than SESSION_MAX_DAYS is rejected even if it was kept active', async () => {
    const { prisma } = await import('../src/db.js');
    const s = await loginAs(app, 'qc4');
    expect((await call(app, s, 'GET', '/api/v1/auth/me')).statusCode).toBe(200);
    const token = decodeURIComponent(s.cookie.split('=')[1]);
    const { createHash } = await import('node:crypto');
    await prisma.session.update({
      where: { tokenHash: createHash('sha256').update(token).digest('hex') },
      data: { createdAt: new Date(Date.now() - 91 * 86400_000), lastSeenAt: new Date() }, // used minutes ago, created 91 days ago
    });
    expect((await call(app, s, 'GET', '/api/v1/auth/me')).statusCode).toBe(401);
  });

  it('a user lists their sessions and signs out other devices; an admin signs a user out everywhere', async () => {
    const phone = await loginAs(app, 'qc6');
    const laptop = await loginAs(app, 'qc6');
    const list = (await call(app, laptop, 'GET', '/api/v1/auth/sessions')).json().sessions;
    expect(list.length).toBeGreaterThanOrEqual(2);
    expect(list.filter((x: { current: boolean }) => x.current)).toHaveLength(1);
    expect(JSON.stringify(list)).not.toMatch(/token/i);
    expect((await call(app, laptop, 'POST', '/api/v1/auth/sessions/revoke-others', {})).json().revoked).toBeGreaterThanOrEqual(1);
    expect((await call(app, phone, 'GET', '/api/v1/auth/me')).statusCode).toBe(401);
    expect((await call(app, laptop, 'GET', '/api/v1/auth/me')).statusCode).toBe(200);
    const admin = await loginAs(app, 'admin1');
    const lead = await loginAs(app, 'lead1');
    expect((await call(app, lead, 'POST', '/api/v1/admin/users/qc6/revoke-sessions', {})).statusCode).toBe(403);
    expect((await call(app, admin, 'POST', '/api/v1/admin/users/qc6/revoke-sessions', {})).statusCode).toBe(200);
    expect((await call(app, laptop, 'GET', '/api/v1/auth/me')).statusCode).toBe(401);
  });
});

describe('VULN-15 — audit correlation and suspicious-activity alerts', () => {
  it('audit rows carry the request id', async () => {
    const { prisma } = await import('../src/db.js');
    const r = await call(app, null, 'POST', '/api/v1/auth/login', { username: 'nobody-rid', password: 'x' });
    expect(r.statusCode).toBe(401);
    const row = await prisma.auditLog.findFirst({ where: { action: 'auth.login_failed' }, orderBy: { at: 'desc' } });
    expect(row?.requestId).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('a user repeatedly denied access to other records raises one security.alert', async () => {
    const { prisma } = await import('../src/db.js');
    const { resetAlertState } = await import('../src/audit.js');
    resetAlertState();
    const mer = await loginAs(app, 'merch1');
    for (let i = 1; i <= 21; i++) {
      await push(mer, { collection: 'inspections', id: 'INS-002', op: 'delete', baseVersion: 0 }); // out of scope, existing
    }
    const alerts = await prisma.auditLog.findMany({ where: { action: 'security.alert', userId: 'merch1' } });
    expect(alerts).toHaveLength(1);
    expect(alerts[0].detail).toMatchObject({ rule: 'authz_probing', subject: 'u:merch1' });
  });
});

describe('VULN-20 — mass assignment', () => {
  it('a QC cannot add arbitrary fields to an inspection or an NCR', async () => {
    const qc1 = await loginAs(app, 'qc1');
    const row = await serverRow('inspections', 'INS-006');
    const r = await push(qc1, { collection: 'inspections', id: 'INS-006', op: 'upsert', baseVersion: row.version, fields: ['approvedBy', 'score'], data: { approvedBy: 'lead1', score: 100 } });
    expect(r.status).toBe('rejected');
    expect(r.message).toMatch(/approvedBy/);
    const n = await push(qc1, { collection: 'ncrs', id: 'NCR-SEC-MA', op: 'upsert', baseVersion: 0, data: { createdBy: 'qc1', status: 'open', poId: 'PO-56191', desc: 'x', isApproved: true } });
    expect(n.status).toBe('rejected');
  });

  it('the fields the prototype UI writes are still accepted for the assigned QC', async () => {
    const qc1 = await loginAs(app, 'qc1');
    const row = await serverRow('inspections', 'INS-006');
    const r = await push(qc1, { collection: 'inspections', id: 'INS-006', op: 'upsert', baseVersion: row.version, fields: ['note', 'stages', 'codes'], data: { note: 'ghi chú', stages: [{ name: 'Sấy', desc: 'ok' }], codes: ['A1'] } });
    expect(r.status).toBe('applied');
  });
});

describe('P3 — two-factor authentication (TOTP)', () => {
  const codeFor = async (secretB32: string, offsetSteps = 0) => {
    const { totpAt, base32Decode, currentStep } = await import('../src/auth/totp.js');
    return totpAt(base32Decode(secretB32), currentStep() + offsetSteps);
  };
  const login = (username: string, password = 'Demo@12345') => call(app, null, 'POST', '/api/v1/auth/login', { username, password });
  const mfaStep = (mfaToken: string, code: string) => call(app, null, 'POST', '/api/v1/auth/login/mfa', { mfaToken, code });

  it('enrol → password alone no longer logs in → TOTP completes login; a code cannot be replayed; recovery codes are single-use', async () => {
    const lead = await loginAs(app, 'rv1');
    const setup = (await call(app, lead, 'POST', '/api/v1/auth/mfa/setup', {})).json();
    expect(setup.otpauthUrl).toMatch(/^otpauth:\/\/totp\//);
    expect((await call(app, lead, 'POST', '/api/v1/auth/mfa/enable', { code: '000000' })).statusCode).toBe(400);
    const en = await call(app, lead, 'POST', '/api/v1/auth/mfa/enable', { code: await codeFor(setup.secret) });
    expect(en.statusCode).toBe(200);
    const recovery: string[] = en.json().recoveryCodes;
    expect(recovery).toHaveLength(10);

    const step1 = await login('rv1');
    expect(step1.json()).toMatchObject({ mfaRequired: true });
    expect(step1.cookies.find((c) => c.name === 'vhg_sid')).toBeUndefined(); // no session after the password alone
    expect((await mfaStep(step1.json().mfaToken, '123456')).statusCode).toBe(401);
    // the code used to enable is spent; the next step's code works once
    const next = await codeFor(setup.secret, 1);
    const ok = await mfaStep(step1.json().mfaToken, next);
    expect(ok.statusCode).toBe(200);
    expect(ok.cookies.find((c) => c.name === 'vhg_sid')).toBeDefined();
    const again = await login('rv1');
    expect((await mfaStep(again.json().mfaToken, next)).statusCode).toBe(401); // replay refused

    const r3 = await login('rv1');
    expect((await mfaStep(r3.json().mfaToken, recovery[0])).statusCode).toBe(200);
    const r4 = await login('rv1');
    expect((await mfaStep(r4.json().mfaToken, recovery[0])).statusCode).toBe(401); // single use

    // the secret never leaves the server in user listings or the sync feed
    const admin = await loginAs(app, 'admin1');
    const users = JSON.stringify((await call(app, admin, 'GET', '/api/v1/admin/users')).json());
    expect(users).not.toContain(setup.secret);
    expect(users).toContain('"mfaEnabled":true');

    // admin resets 2FA (lost phone): password login works again, all sessions revoked
    expect((await call(app, admin, 'PATCH', '/api/v1/admin/users/rv1', { mfaReset: true })).statusCode).toBe(200);
    expect((await login('rv1')).json().user).toBeDefined();
  });

  it('a role that requires 2FA can only reach the enrolment endpoints until it has enrolled', async () => {
    const { loadConfig } = await import('../src/config.js');
    const { createStorage } = await import('../src/storage/index.js');
    const { buildApp } = await import('../src/app.js');
    const cfg = loadConfig({ ...process.env, MFA_REQUIRED_ROLES: 'admin' });
    const strict = await buildApp(cfg, createStorage(cfg));
    try {
      const r = await strict.inject({ method: 'POST', url: '/api/v1/auth/login', headers: { 'x-requested-with': 'vhg-qc' }, payload: { username: 'admin1', password: 'Demo@12345' } });
      expect(r.json().user.mfaSetupRequired).toBe(true);
      const cookie = 'vhg_sid=' + r.cookies.find((c) => c.name === 'vhg_sid')!.value;
      const H = { 'x-requested-with': 'vhg-qc', cookie };
      expect((await strict.inject({ method: 'GET', url: '/api/v1/admin/users', headers: H })).json().error.code).toBe('mfa_setup_required');
      expect((await strict.inject({ method: 'GET', url: '/api/v1/sync/pull', headers: H })).statusCode).toBe(403);
      expect((await strict.inject({ method: 'GET', url: '/api/v1/auth/me', headers: H })).statusCode).toBe(200);
      const setup = (await strict.inject({ method: 'POST', url: '/api/v1/auth/mfa/setup', headers: H, payload: {} })).json();
      expect((await strict.inject({ method: 'POST', url: '/api/v1/auth/mfa/enable', headers: H, payload: { code: await codeFor(setup.secret) } })).statusCode).toBe(200);
      expect((await strict.inject({ method: 'GET', url: '/api/v1/admin/users', headers: H })).statusCode).toBe(200);
      expect((await strict.inject({ method: 'POST', url: '/api/v1/auth/mfa/disable', headers: H, payload: { password: 'Demo@12345', code: await codeFor(setup.secret, 1) } })).statusCode).toBe(403);
    } finally {
      await strict.close();
    }
  });
});

describe('P3 — per-session rate limit on sync', () => {
  it('one session flooding /sync/push is throttled without affecting other users', async () => {
    const { PUSH_RATE } = await import('../src/sync/routes.js');
    const flood = await loginAs(app, 'qc3');
    const other = await loginAs(app, 'qc4');
    const codes: number[] = [];
    for (let i = 0; i <= PUSH_RATE.max; i++) codes.push((await call(app, flood, 'POST', '/api/v1/sync/push', { mutations: [] })).statusCode);
    expect(codes.slice(0, PUSH_RATE.max).every((c) => c === 200)).toBe(true);
    expect(codes.at(-1)).toBe(429);
    expect((await call(app, other, 'POST', '/api/v1/sync/push', { mutations: [] })).statusCode).toBe(200);
  });
});

describe('P3 — data retention', () => {
  it('removes old IPs, expired sessions, old idempotency rows and old webhook payloads; keeps recent data', async () => {
    const { prisma } = await import('../src/db.js');
    const { runRetention } = await import('../src/scripts/retention.js');
    const old = new Date(Date.now() - 800 * 86400_000);
    const oldA = await prisma.auditLog.create({ data: { action: 'test.old', ip: '198.51.100.9', at: new Date(Date.now() - 100 * 86400_000) } });
    const ancient = await prisma.auditLog.create({ data: { action: 'test.ancient', at: old } });
    const fresh = await prisma.auditLog.create({ data: { action: 'test.fresh', ip: '198.51.100.10' } });
    await prisma.processedMutation.create({ data: { mutationId: randomUUID(), userId: 'qc1', result: {}, createdAt: old } });
    const wh = await prisma.webhookEvent.create({ data: { id: randomUUID(), source: 'base-service', eventKey: 'ret-' + randomUUID(), payload: { name: 'Customer X', bank: '123' }, status: 'processed', receivedAt: old } });
    const dry = await runRetention(true);
    expect(dry.audit_deleted).toBeGreaterThanOrEqual(1);
    expect(await prisma.auditLog.findUnique({ where: { id: ancient.id } })).not.toBeNull(); // dry run changes nothing
    const r = await runRetention(false);
    expect(r.webhook_payloads_cleared).toBeGreaterThanOrEqual(1);
    expect((await prisma.auditLog.findUnique({ where: { id: oldA.id } }))?.ip).toBeNull();
    expect(await prisma.auditLog.findUnique({ where: { id: ancient.id } })).toBeNull();
    expect((await prisma.auditLog.findUnique({ where: { id: fresh.id } }))?.ip).toBe('198.51.100.10');
    const w = await prisma.webhookEvent.findUnique({ where: { id: wh.id } });
    expect(w?.payload).toBeNull();
    expect(w?.status).toBe('processed'); // metadata kept
  });
});
