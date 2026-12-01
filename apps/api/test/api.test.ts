import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { createHash } from 'node:crypto';
import sharp from 'sharp';
import type { FastifyInstance } from 'fastify';
import { freshApp, loginAs, call, mid, pullAll, multipart, type Session } from './setup.js';

let app: FastifyInstance;
let admin: Session, lead: Session, qc1: Session, qc3: Session, mer: Session;

beforeAll(async () => {
  app = await freshApp();
  admin = await loginAs(app, 'admin', 'Admin@12345');
  lead = await loginAs(app, 'lead1');
  qc1 = await loginAs(app, 'qc1');
  qc3 = await loginAs(app, 'qc3');
  mer = await loginAs(app, 'mer1');
});
afterAll(async () => {
  await app?.close();
  const { prisma } = await import('../src/db.js');
  await prisma.$disconnect();
});

const push = (s: Session, mutations: unknown[]) => call(app, s, 'POST', '/api/v1/sync/push', { mutations });
async function server(s: Session, coll: string, id: string) {
  return (await pullAll(app, s)).records.get(`${coll}:${id}`);
}

describe('auth', () => {
  it('rejects wrong password with a generic message', async () => {
    const r = await call(app, null, 'POST', '/api/v1/auth/login', { username: 'qc1', password: 'nope-nope' });
    expect(r.statusCode).toBe(401);
    expect(r.json().error.message).toMatch(/^Sai tên đăng nhập hoặc mật khẩu/);
  });
  it('requires a session for data endpoints', async () => {
    expect((await call(app, null, 'GET', '/api/v1/sync/pull')).statusCode).toBe(401);
  });
  it('blocks mutating requests without the CSRF header', async () => {
    const r = await app.inject({ method: 'POST', url: '/api/v1/sync/push', headers: { cookie: qc1.cookie }, payload: { mutations: [] } });
    expect(r.statusCode).toBe(403);
  });
  it('stores passwords hashed (scrypt), never plaintext', async () => {
    const { prisma } = await import('../src/db.js');
    const u = await prisma.user.findUniqueOrThrow({ where: { id: 'qc1' } });
    expect(u.passwordHash.startsWith('scrypt$')).toBe(true);
    expect(u.passwordHash).not.toContain('Demo@12345');
  });
  it('logout revokes the session', async () => {
    const s = await loginAs(app, 'qc2');
    expect((await call(app, s, 'POST', '/api/v1/auth/logout', {})).statusCode).toBe(200);
    expect((await call(app, s, 'GET', '/api/v1/auth/me')).statusCode).toBe(401);
  });
});

describe('data scope (pull)', () => {
  it('QC only receives inspections assigned to / followed by them', async () => {
    const { records } = await pullAll(app, qc1);
    const insp = [...records.entries()].filter(([k, v]) => k.startsWith('inspections:') && v.data);
    expect(insp.length).toBeGreaterThan(0);
    for (const [, v] of insp) {
      const d = v.data!;
      expect(d.assignedTo === 'qc1' || (d.followers as string[] | undefined)?.includes('qc1')).toBe(true);
    }
    expect(records.has('inspections:INS-PLY-56191')).toBe(false); // assigned to qc4
  });
  it('notifications are private to the recipient', async () => {
    const { records } = await pullAll(app, qc1);
    for (const [k, v] of records) if (k.startsWith('notifications:') && v.data) expect(v.data.to).toBe('qc1');
  });
  it('Lead sees everything', async () => {
    const { records } = await pullAll(app, lead);
    expect(records.has('inspections:INS-PLY-56191')).toBe(true);
    expect(records.has('users:qc1')).toBe(true);
    const po = records.get('pos:PO-56191')!.data!;
    expect(Array.isArray(po.lines)).toBe(true);
  });
  it('scopeKey changes when a new task is assigned to the QC', async () => {
    const before = (await pullAll(app, qc3)).scopeKey;
    const r = await push(lead, [{ mutationId: mid(), collection: 'inspections', id: 'INS-T-SCOPE', op: 'upsert', baseVersion: 0,
      data: { id: 'INS-T-SCOPE', type: 'FIN', poId: 'PO-48151', assignedTo: 'qc3', createdBy: 'lead1', status: 'pending', dueDate: '2026-12-01', checklistItems: null } }]);
    expect(r.json().results[0].status).toBe('applied');
    const after = await pullAll(app, qc3);
    expect(after.scopeKey).not.toBe(before);
    expect(after.records.get('inspections:INS-T-SCOPE')?.data?.assignedTo).toBe('qc3');
  });
});

describe('authorization on push (server is the authority)', () => {
  it('QC cannot create/assign inspections', async () => {
    const r = await push(qc1, [{ mutationId: mid(), collection: 'inspections', id: 'INS-T-QC', op: 'upsert', baseVersion: 0,
      data: { id: 'INS-T-QC', type: 'FIN', poId: 'PO-48151', assignedTo: 'qc1', createdBy: 'qc1', status: 'pending' } }]);
    expect(r.json().results[0]).toMatchObject({ status: 'rejected', code: 'forbidden' });
  });
  it('QC can work on and submit their own task, but cannot approve it', async () => {
    const cur = (await server(qc1, 'inspections', 'INS-FIN-48151'))!;
    let r = await push(qc1, [{ mutationId: mid(), collection: 'inspections', id: 'INS-FIN-48151', op: 'upsert', baseVersion: cur.version,
      fields: ['status', 'note'], data: { ...cur.data, status: 'draft', note: 'đang kiểm' } }]);
    expect(r.json().results[0].status).toBe('applied');
    const v = r.json().results[0].version;
    r = await push(qc1, [{ mutationId: mid(), collection: 'inspections', id: 'INS-FIN-48151', op: 'upsert', baseVersion: v,
      fields: ['status'], data: { ...cur.data, status: 'approved' } }]);
    expect(r.json().results[0].status).toBe('rejected');
    r = await push(qc1, [{ mutationId: mid(), collection: 'inspections', id: 'INS-FIN-48151', op: 'upsert', baseVersion: v,
      fields: ['status', 'submittedAt'], data: { ...cur.data, status: 'submitted', submittedAt: new Date().toISOString() } }]);
    expect(r.json().results[0].status).toBe('applied');
  });
  it('QC cannot reassign or change due date', async () => {
    const cur = (await server(qc1, 'inspections', 'INS-DIR-96-TODAY'))!;
    const r = await push(qc1, [{ mutationId: mid(), collection: 'inspections', id: 'INS-DIR-96-TODAY', op: 'upsert', baseVersion: cur.version,
      fields: ['assignedTo'], data: { ...cur.data, assignedTo: 'qc2' } }]);
    expect(r.json().results[0].status).toBe('rejected');
  });
  it("QC cannot modify another QC's inspection (IDOR)", async () => {
    const r = await push(qc3, [{ mutationId: mid(), collection: 'inspections', id: 'INS-DIR-96-TODAY', op: 'upsert', baseVersion: 1,
      fields: ['note'], data: { note: 'hack' } }]);
    const res = r.json().results[0];
    expect(['rejected', 'conflict']).toContain(res.status);
    const cur = (await server(lead, 'inspections', 'INS-DIR-96-TODAY'))!;
    expect(cur.data!.note).not.toBe('hack');
  });
  it('Merchandiser is read-only (may only follow)', async () => {
    const cur = (await server(mer, 'inspections', 'INS-001'))!;
    let r = await push(mer, [{ mutationId: mid(), collection: 'inspections', id: 'INS-001', op: 'upsert', baseVersion: cur.version, fields: ['status'], data: { ...cur.data, status: 'approved' } }]);
    expect(r.json().results[0].status).toBe('rejected');
    const fol = (cur.data!.followers as string[]).filter((x) => x !== 'mer1');
    r = await push(mer, [{ mutationId: mid(), collection: 'inspections', id: 'INS-001', op: 'upsert', baseVersion: cur.version, fields: ['followers'], data: { ...cur.data, followers: fol } }]);
    expect(r.json().results[0].status).toBe('applied');
  });
  it('container loading: QC fills & submits own load, cannot approve, is locked after submit; Lead approves', async () => {
    const id = 'LOAD-T-1';
    let r = await push(lead, [{ mutationId: mid(), collection: 'loads', id, op: 'upsert', baseVersion: 0,
      data: { id, poId: 'PO-48151', assignedTo: 'qc1', createdBy: 'lead1', status: 'open', date: '2026-11-20', note: 'kiểm hút ẩm',
        checklistItems: [{ id: 'desiccant-packs', label: 'Số gói hút ẩm', type: 'number', result: null, value: '' }] } }]);
    expect(r.json().results[0].status).toBe('applied');
    let cur = (await server(qc1, 'loads', id))!;
    r = await push(qc1, [{ mutationId: mid(), collection: 'loads', id, op: 'upsert', baseVersion: cur.version, fields: ['checklistItems', 'containerNo', 'date'],
      data: { ...cur.data, containerNo: 'MSUN6953843', date: '2026-11-21', checklistItems: [{ ...(cur.data!.checklistItems as object[])[0], result: 'pass', value: '10' }] } }]);
    expect(r.json().results[0].status).toBe('applied');
    cur = (await server(qc1, 'loads', id))!;
    r = await push(qc1, [{ mutationId: mid(), collection: 'loads', id, op: 'upsert', baseVersion: cur.version, fields: ['status'], data: { ...cur.data, status: 'approved' } }]);
    expect(r.json().results[0].status).toBe('rejected');
    r = await push(qc1, [{ mutationId: mid(), collection: 'loads', id, op: 'upsert', baseVersion: cur.version, fields: ['status', 'submittedAt'], data: { ...cur.data, status: 'submitted', submittedAt: new Date().toISOString() } }]);
    expect(r.json().results[0].status).toBe('applied');
    cur = (await server(qc1, 'loads', id))!;
    r = await push(qc1, [{ mutationId: mid(), collection: 'loads', id, op: 'upsert', baseVersion: cur.version, fields: ['containerNo'], data: { ...cur.data, containerNo: 'XXXX1234567' } }]);
    expect(r.json().results[0].status).toBe('rejected');
    r = await push(lead, [{ mutationId: mid(), collection: 'loads', id, op: 'upsert', baseVersion: cur.version, fields: ['status', 'approvedAt', 'approvedBy'], data: { ...cur.data, status: 'approved', approvedAt: new Date().toISOString(), approvedBy: 'lead1' } }]);
    expect(r.json().results[0].status).toBe('applied');
  });
  it('Lead rejecting a form needs a reason; approval time is server-stamped', async () => {
    const cur = (await server(lead, 'inspections', 'INS-002'))!;
    expect(cur.data!.status).toBe('submitted');
    let r = await push(lead, [{ mutationId: mid(), collection: 'inspections', id: 'INS-002', op: 'upsert', baseVersion: cur.version, fields: ['status'], data: { ...cur.data, status: 'rejected' } }]);
    expect(r.json().results[0].status).toBe('rejected');
    r = await push(lead, [{ mutationId: mid(), collection: 'inspections', id: 'INS-002', op: 'upsert', baseVersion: cur.version,
      fields: ['status', 'approvedAt'], data: { ...cur.data, status: 'approved', approvedAt: '2000-01-01T00:00:00Z' } }]);
    const res = r.json().results[0];
    expect(res.status).toBe('applied');
    expect(new Date(res.data.approvedAt).getFullYear()).toBeGreaterThan(2020);
  });
  it('notifications cannot be spoofed nor read-marked for someone else', async () => {
    let r = await push(qc1, [{ mutationId: mid(), collection: 'notifications', id: 'N-T-1', op: 'upsert', baseVersion: 0, data: { id: 'N-T-1', to: 'lead1', by: 'lead1', text: 'fake', read: false } }]);
    expect(r.json().results[0].status).toBe('rejected');
    r = await push(qc1, [{ mutationId: mid(), collection: 'notifications', id: 'N-T-2', op: 'upsert', baseVersion: 0, data: { id: 'N-T-2', to: 'lead1', by: 'qc1', text: 'ok', read: false, ref: { kind: 'insp', id: 'INS-006' } } }]);
    expect(r.json().results[0].status).toBe('applied');
    r = await push(qc3, [{ mutationId: mid(), collection: 'notifications', id: 'N-T-2', op: 'upsert', baseVersion: 1, fields: ['read'], data: { read: true } }]);
    expect(r.json().results[0].status).toBe('rejected');
  });
  it('rejects base64 images embedded in records', async () => {
    const r = await push(lead, [{ mutationId: mid(), collection: 'ncrs', id: 'NCR-T-B64', op: 'upsert', baseVersion: 0,
      data: { id: 'NCR-T-B64', status: 'open', poId: 'PO-48150', photos: [{ url: 'data:image/jpeg;base64,/9j/4AAQ' }] } }]);
    expect(r.json().results[0]).toMatchObject({ status: 'rejected', code: 'invalid' });
  });
  it('rejects records referencing unknown POs (FK)', async () => {
    const r = await push(lead, [{ mutationId: mid(), collection: 'inspections', id: 'INS-T-FK', op: 'upsert', baseVersion: 0,
      data: { id: 'INS-T-FK', type: 'FIN', poId: 'PO-DOES-NOT-EXIST', assignedTo: 'qc1', createdBy: 'lead1', status: 'pending' } }]);
    expect(r.json().results[0].status).toBe('rejected');
  });
});

describe('idempotency & conflicts', () => {
  it('a retried mutation is applied exactly once', async () => {
    const m = { mutationId: mid(), collection: 'ncrs', id: 'NCR-T-IDEM', op: 'upsert', baseVersion: 0,
      data: { id: 'NCR-T-IDEM', status: 'open', poId: 'PO-48150', severity: 'minor', desc: 'x', createdBy: 'lead1' } };
    const a = (await push(lead, [m])).json().results[0];
    const b = (await push(lead, [m])).json().results[0];
    expect(a).toEqual(b);
    expect(a.version).toBe(1);
    expect((await server(lead, 'ncrs', 'NCR-T-IDEM'))!.version).toBe(1);
  });
  it('concurrent edits of different fields merge; same field → conflict (no silent overwrite)', async () => {
    const base = (await server(lead, 'ncrs', 'NCR-T-IDEM'))!;
    // device A (lead) edits desc
    let r = await push(lead, [{ mutationId: mid(), collection: 'ncrs', id: 'NCR-T-IDEM', op: 'upsert', baseVersion: base.version, fields: ['desc'], data: { ...base.data, desc: 'A' } }]);
    expect(r.json().results[0].status).toBe('applied');
    // device B (admin, same stale base) edits severity → merges
    r = await push(admin, [{ mutationId: mid(), collection: 'ncrs', id: 'NCR-T-IDEM', op: 'upsert', baseVersion: base.version, fields: ['severity'], data: { ...base.data, severity: 'major' } }]);
    expect(r.json().results[0].status).toBe('applied');
    expect(r.json().results[0].data).toMatchObject({ desc: 'A', severity: 'major' });
    // device B edits desc from the stale base → conflict, server keeps A
    r = await push(admin, [{ mutationId: mid(), collection: 'ncrs', id: 'NCR-T-IDEM', op: 'upsert', baseVersion: base.version, fields: ['desc'], data: { ...base.data, desc: 'B' } }]);
    const c = r.json().results[0];
    expect(c.status).toBe('conflict');
    expect(c.fields).toEqual(['desc']);
    expect(c.serverData.desc).toBe('A');
    const conflicts = (await call(app, admin, 'GET', '/api/v1/sync/conflicts')).json().conflicts;
    expect(conflicts.some((x: { id: string }) => x.id === c.conflictId)).toBe(true);
  });
  it('editing a record deleted on the server is a conflict, not a resurrection', async () => {
    const cur = (await server(lead, 'ncrs', 'NCR-T-IDEM'))!;
    await push(lead, [{ mutationId: mid(), collection: 'ncrs', id: 'NCR-T-IDEM', op: 'delete', baseVersion: cur.version }]);
    const r = await push(admin, [{ mutationId: mid(), collection: 'ncrs', id: 'NCR-T-IDEM', op: 'upsert', baseVersion: cur.version, fields: ['desc'], data: { ...cur.data, desc: 'late' } }]);
    expect(r.json().results[0]).toMatchObject({ status: 'conflict', serverDeleted: true });
    const pulled = (await pullAll(app, lead)).records.get('ncrs:NCR-T-IDEM')!;
    expect(pulled.data).toBeNull(); // tombstone delivered
  });
  it('writes an audit log for business changes', async () => {
    const r = (await call(app, admin, 'GET', '/api/v1/admin/audit?entityType=inspections&entityId=INS-002')).json();
    expect(r.entries.some((e: { action: string }) => e.action === 'inspections.update')).toBe(true);
  });
});

describe('attachments', () => {
  const jpeg = async (exif = false) => {
    let p = sharp({ create: { width: 800, height: 600, channels: 3, background: '#8a5' } }).jpeg();
    if (exif) p = p.withExif({ IFD0: { Make: 'TestCam' }, IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '10/1 0/1 0/1' } } as never);
    return p.toBuffer();
  };
  const upload = (s: Session, id: string, data: Buffer, entityId = 'INS-DIR-96-TODAY', checksum?: string, name = 'a.jpg', type = 'image/jpeg') => {
    const mp = multipart({ entityType: 'inspections', entityId, checksum: checksum ?? createHash('sha256').update(data).digest('hex') }, { name, type, data });
    return call(app, s, 'PUT', `/api/v1/attachments/${id}`, mp.body, { 'content-type': mp.contentType });
  };

  it('uploads, strips EXIF/GPS, makes a thumbnail, and is idempotent on retry', async () => {
    const buf = await jpeg(true);
    const id = 'aaaaaaaa-0000-4000-8000-000000000001';
    const r1 = await upload(qc1, id, buf);
    expect(r1.statusCode).toBe(201);
    const r2 = await upload(qc1, id, buf);
    expect(r2.statusCode).toBe(200);
    expect(r2.json().duplicate).toBe(true);
    const full = await call(app, qc1, 'GET', `/files/${id}/full`);
    expect(full.statusCode).toBe(200);
    const meta = await sharp(full.rawPayload).metadata();
    expect(meta.exif).toBeUndefined();
    const th = await call(app, qc1, 'GET', `/files/${id}/thumb`);
    expect((await sharp(th.rawPayload).metadata()).width).toBeLessThanOrEqual(360);
    const { prisma } = await import('../src/db.js');
    expect(await prisma.attachment.count({ where: { id } })).toBe(1);
  });
  it('rejects a fake image (wrong content) and a checksum mismatch', async () => {
    const fake = Buffer.from('MZ\x90\x00 this is not an image');
    expect((await upload(qc1, 'aaaaaaaa-0000-4000-8000-000000000002', fake, undefined, undefined, 'evil.jpg')).statusCode).toBe(422);
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><rect width="10" height="10"/></svg>');
    expect((await upload(qc1, 'aaaaaaaa-0000-4000-8000-000000000003', svg, undefined, undefined, 'x.svg', 'image/svg+xml')).statusCode).toBe(422);
    const buf = await jpeg();
    expect((await upload(qc1, 'aaaaaaaa-0000-4000-8000-000000000004', buf, undefined, 'f'.repeat(64))).statusCode).toBe(422);
  });
  it('enforces record-level access (no IDOR via attachment id)', async () => {
    const id = 'aaaaaaaa-0000-4000-8000-000000000001';
    expect((await call(app, qc3, 'GET', `/files/${id}/full`)).statusCode).toBe(404);
    expect((await call(app, qc3, 'GET', `/api/v1/attachments/${id}`)).statusCode).toBe(404);
    expect((await call(app, lead, 'GET', `/files/${id}/full`)).statusCode).toBe(200);
    expect((await upload(qc3, 'aaaaaaaa-0000-4000-8000-000000000005', await jpeg())).statusCode).toBe(403);
    expect((await upload(mer, 'aaaaaaaa-0000-4000-8000-000000000006', await jpeg(), 'INS-001')).statusCode).toBe(403);
    expect((await call(app, null, 'GET', `/files/${id}/full`)).statusCode).toBe(401);
  });
  it('asks the client to retry when the record is not on the server yet', async () => {
    const r = await upload(lead, 'aaaaaaaa-0000-4000-8000-000000000007', await jpeg(), 'INS-NOT-YET');
    expect(r.statusCode).toBe(409);
    expect(r.json().error.code).toBe('entity_missing');
  });
  it('flags photos removed from the record as unreferenced (orphan GC)', async () => {
    const { prisma } = await import('../src/db.js');
    const id = 'aaaaaaaa-0000-4000-8000-000000000001';
    expect((await prisma.attachment.findUniqueOrThrow({ where: { id } })).unreferencedAt).not.toBeNull(); // uploaded, not yet linked
    const cur = (await server(qc1, 'inspections', 'INS-DIR-96-TODAY'))!;
    let r = await push(qc1, [{ mutationId: mid(), collection: 'inspections', id: 'INS-DIR-96-TODAY', op: 'upsert', baseVersion: cur.version, fields: ['photos'],
      data: { ...cur.data, photos: [{ url: `/files/${id}/full`, at: new Date().toISOString(), by: 'qc1' }] } }]);
    expect(r.json().results[0].status).toBe('applied');
    expect((await prisma.attachment.findUniqueOrThrow({ where: { id } })).unreferencedAt).toBeNull();
    r = await push(qc1, [{ mutationId: mid(), collection: 'inspections', id: 'INS-DIR-96-TODAY', op: 'upsert', baseVersion: r.json().results[0].version, fields: ['photos'], data: { ...cur.data, photos: [] } }]);
    expect(r.json().results[0].status).toBe('applied');
    expect((await prisma.attachment.findUniqueOrThrow({ where: { id } })).unreferencedAt).not.toBeNull();
  });
  it('photos reused by an NCR are visible to whoever can see that NCR', async () => {
    const id = 'aaaaaaaa-0000-4000-8000-000000000001';
    const url = `/files/${id}/full`;
    expect((await call(app, mer, 'GET', url)).statusCode).toBe(404);
    const r = await push(lead, [{ mutationId: mid(), collection: 'ncrs', id: 'NCR-T-PH', op: 'upsert', baseVersion: 0,
      data: { id: 'NCR-T-PH', status: 'open', poId: 'PO-56191', inspId: 'INS-DIR-96-TODAY', createdBy: 'lead1', followers: ['mer1'], photos: [{ url }] } }]);
    expect(r.json().results[0].status).toBe('applied');
    expect((await call(app, mer, 'GET', url)).statusCode).toBe(200);
    expect((await call(app, qc3, 'GET', url)).statusCode).toBe(404);
  });
  it('QA BUG-02: a QC cannot gain access to a foreign photo by referencing it in their own NCR', async () => {
    const id = 'aaaaaaaa-0000-4000-8000-000000000001'; // photo of INS-DIR-96-TODAY (qc1), invisible to qc3
    const url = `/files/${id}/full`;
    const r = await push(qc3, [{ mutationId: mid(), collection: 'ncrs', id: 'NCR-T-STEAL', op: 'upsert', baseVersion: 0,
      data: { id: 'NCR-T-STEAL', status: 'open', poId: 'PO-48201', inspId: 'INS-004', createdBy: 'qc3', severity: 'minor', photos: [{ url }] } }]);
    expect(r.json().results[0]).toMatchObject({ status: 'rejected', code: 'forbidden' });
    expect((await call(app, qc3, 'GET', url)).statusCode).toBe(404);
    // Defence in depth: even an NCR already holding the reference (e.g. written before the fix) only
    // shares photos of its own inspection.
    await push(lead, [{ mutationId: mid(), collection: 'ncrs', id: 'NCR-T-STEAL2', op: 'upsert', baseVersion: 0,
      data: { id: 'NCR-T-STEAL2', status: 'open', poId: 'PO-48201', inspId: 'INS-004', createdBy: 'lead1', followers: ['qc3'], photos: [{ url }] } }]);
    expect((await call(app, qc3, 'GET', url)).statusCode).toBe(404);
    // Own photos and not-yet-uploaded photos (offline: record first, upload later) stay allowed.
    const ok = await push(qc3, [{ mutationId: mid(), collection: 'ncrs', id: 'NCR-T-OWN', op: 'upsert', baseVersion: 0,
      data: { id: 'NCR-T-OWN', status: 'open', poId: 'PO-48201', inspId: 'INS-004', createdBy: 'qc3', severity: 'minor', photos: [{ url: '/files/bbbbbbbb-0000-4000-8000-000000000009/full' }] } }]);
    expect(ok.json().results[0].status).toBe('applied');
  });
});

describe('QA BUG-03: deleted records stay deleted', () => {
  it('a QC cannot re-create an NCR that Lead deleted, even with the current version', async () => {
    let r = await push(qc1, [{ mutationId: mid(), collection: 'ncrs', id: 'NCR-T-DEL', op: 'upsert', baseVersion: 0,
      data: { id: 'NCR-T-DEL', status: 'open', poId: 'PO-48150', inspId: 'INS-006', createdBy: 'qc1', severity: 'major' } }]);
    expect(r.json().results[0].status).toBe('applied');
    r = await push(lead, [{ mutationId: mid(), collection: 'ncrs', id: 'NCR-T-DEL', op: 'delete', baseVersion: r.json().results[0].version }]);
    const v = r.json().results[0].version;
    r = await push(qc1, [{ mutationId: mid(), collection: 'ncrs', id: 'NCR-T-DEL', op: 'upsert', baseVersion: v,
      data: { id: 'NCR-T-DEL', status: 'open', poId: 'PO-48150', inspId: 'INS-006', createdBy: 'qc1', severity: 'major', desc: 'again' } }]);
    expect(r.json().results[0]).toMatchObject({ status: 'rejected', code: 'forbidden' });
    expect((await pullAll(app, lead)).records.get('ncrs:NCR-T-DEL')!.data).toBeNull();
  });
});

describe('admin', () => {
  it('only admin manages accounts; role change revokes sessions', async () => {
    expect((await call(app, lead, 'GET', '/api/v1/admin/users')).statusCode).toBe(403);
    let r = await call(app, admin, 'POST', '/api/v1/admin/users', { username: 'new.qc', name: 'QC Mới', role: 'qc', password: 'short' });
    expect(r.statusCode).toBe(400);
    r = await call(app, admin, 'POST', '/api/v1/admin/users', { username: 'new.qc', name: 'QC Mới', role: 'qc', password: 'LongEnough1' });
    expect(r.statusCode).toBe(200);
    const s = await loginAs(app, 'new.qc', 'LongEnough1');
    r = await call(app, admin, 'PATCH', `/api/v1/admin/users/${r.json().user.id}`, { role: 'mer' });
    expect(r.statusCode).toBe(200);
    expect((await call(app, s, 'GET', '/api/v1/auth/me')).statusCode).toBe(401);
  });
  it('health endpoint reports db + storage', async () => {
    const r = (await call(app, null, 'GET', '/api/health')).json();
    expect(r).toMatchObject({ status: 'ok', db: true, storage: true });
  });
});
