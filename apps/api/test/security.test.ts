/**
 * Security regression tests for docs/security/02_VULNERABILITY_REGISTER.md (P0 remediation).
 * Each test reproduces the original proof-of-concept and asserts the safe behaviour.
 */
import { createHash, randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import sharp from 'sharp';
import { freshApp, loginAs, call, mid, pullAll, multipart, type Session } from './setup';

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
      const r = await push(qc, { collection: 'ncrs', id: 'NCR-SEC-' + createHash('md5').update(url).digest('hex').slice(0, 6), op: 'upsert', baseVersion: 0, data: { createdBy: 'qc2', status: 'open', poId: 'PO-56191', desc: 'x', photos: [{ url }] } });
      expect(r.status, url).toBe('rejected');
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
    const n = await push(qc2, { collection: 'ncrs', id: 'NCR-SEC-STEAL', op: 'upsert', baseVersion: 0, data: { createdBy: 'qc2', status: 'open', poId: 'PO-56191', desc: 'x', photos: [{ url: `/files/${attId}/full` }] } });
    expect(n.status).toBe('rejected');
    expect((await call(app, qc2, 'GET', `/files/${attId}/full`)).statusCode).toBe(404);
  });
});
