// Post-deploy smoke test against a running stack (creates test data — use on staging).
// Usage: BASE=https://qc.example.com ADMIN_PASSWORD=... node deploy/scripts/smoke.mjs
// For a self-signed local cert: NODE_TLS_REJECT_UNAUTHORIZED=0
import { createHash, randomUUID } from 'node:crypto';
import sharp from 'sharp';

const BASE = process.env.BASE ?? 'https://localhost';
const tag = Date.now().toString(36).toUpperCase();
const H = { 'X-Requested-With': 'vhg-qc' };
let fails = 0;
const ok = (c, m) => { console.log(`${c ? 'PASS' : 'FAIL'}  ${m}`); if (!c) fails++; };

async function session(username, password) {
  const r = await fetch(`${BASE}/api/v1/auth/login`, { method: 'POST', headers: { ...H, 'Content-Type': 'application/json' }, body: JSON.stringify({ username, password }) });
  if (!r.ok) throw new Error(`login ${username}: ${r.status} ${await r.text()}`);
  const cookie = r.headers.get('set-cookie').split(';')[0];
  const call = async (method, path, body, extra = {}) => {
    const init = { method, headers: { ...H, cookie, ...extra } };
    if (body instanceof FormData) init.body = body;
    else if (body !== undefined) { init.body = JSON.stringify(body); init.headers['Content-Type'] = 'application/json'; }
    return fetch(`${BASE}${path}`, init);
  };
  return { call, json: async (...a) => (await call(...a)).json() };
}

const admin = await session('admin', process.env.ADMIN_PASSWORD);
const pw = 'Smoke@' + tag;
for (const [u, role] of [[`lead${tag}`.toLowerCase(), 'lead'], [`qc${tag}`.toLowerCase(), 'qc'], [`qcx${tag}`.toLowerCase(), 'qc']]) {
  const r = await admin.call('POST', '/api/v1/admin/users', { username: u, name: `Smoke ${role}`, role, password: pw });
  ok(r.status === 200, `admin creates ${role} ${u}`);
}
const leadId = `lead-lead${tag}`.toLowerCase(), qcId = `qc-qc${tag}`.toLowerCase();
const po = `PO-SMOKE-${tag}`;
ok((await admin.call('PUT', `/api/v1/admin/pos/${po}`, { product: 'Smoke PO', factory: 'Test', buyer: 'Test', etd: '2026-12-31', lines: [{ code: 'A', name: 'Item A', qty: 10, unit: 'pcs' }] })).status === 200, 'admin upserts PO');

const lead = await session(`lead${tag}`.toLowerCase(), pw);
const qc = await session(`qc${tag}`.toLowerCase(), pw);
const qcx = await session(`qcx${tag}`.toLowerCase(), pw);
const ins = `INS-SMOKE-${tag}`;
let r = await lead.json('POST', '/api/v1/sync/push', { mutations: [{ mutationId: randomUUID(), collection: 'inspections', id: ins, op: 'upsert', baseVersion: 0,
  data: { id: ins, type: 'FIN', poId: po, assignedTo: qcId, createdBy: leadId, status: 'pending', dueDate: '2026-12-01', photos: [] } }] });
ok(r.results[0].status === 'applied', 'lead assigns inspection');

const img = await sharp({ create: { width: 1200, height: 900, channels: 3, background: '#4a7' } }).jpeg().toBuffer();
const att = randomUUID();
const fd = new FormData();
fd.append('entityType', 'inspections'); fd.append('entityId', ins);
fd.append('checksum', createHash('sha256').update(img).digest('hex'));
fd.append('file', new Blob([img], { type: 'image/jpeg' }), 'p.jpg');
ok((await qc.call('PUT', `/api/v1/attachments/${att}`, fd)).status === 201, 'QC uploads photo (object storage)');
ok((await qc.call('PUT', `/api/v1/attachments/${att}`, fd)).status === 200, 'retry upload is idempotent');
r = await qc.json('POST', '/api/v1/sync/push', { mutations: [{ mutationId: randomUUID(), collection: 'inspections', id: ins, op: 'upsert', baseVersion: 1, fields: ['photos', 'status'],
  data: { photos: [{ url: `/files/${att}/full`, at: new Date().toISOString(), by: qcId }], status: 'draft' } }] });
ok(r.results[0].status === 'applied', 'QC links photo + starts inspection');
const f = await lead.call('GET', `/files/${att}/full`);
ok(f.status === 200 && (await f.arrayBuffer()).byteLength > 1000, 'lead reads photo via proxy');
ok((await lead.call('GET', `/files/${att}/thumb`)).status === 200, 'thumbnail available');
ok((await qcx.call('GET', `/files/${att}/full`)).status === 404, 'other QC cannot read the photo');
ok((await fetch(`${BASE}/files/${att}/full`)).status === 401, 'anonymous cannot read the photo');
const sw = await fetch(`${BASE}/sw.js`);
ok(sw.status === 200 && /no-cache/.test(sw.headers.get('cache-control') ?? ''), 'service worker served with no-cache');
console.log(JSON.stringify({ inspection: ins, attachment: att, fails }));
process.exit(fails ? 1 : 0);
