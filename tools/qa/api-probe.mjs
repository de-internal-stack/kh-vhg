#!/usr/bin/env node
/**
 * QA black-box API probe — runs against a LIVE API instance with demo data
 * (never production). Destructive: creates/modifies records. Use a throw-away DB copy.
 *
 *   QA_BASE=http://localhost:3001 node tools/qa/api-probe.mjs [--out docs/qa/evidence/api-probe.json]
 *
 * Passwords are read from apps/api/.env (DEMO_PASSWORD, ADMIN_PASSWORD) or env QA_DEMO_PW / QA_ADMIN_PW.
 * Each check prints PASS/FAIL with an ID that maps to docs/qa/03_TEST_CASES.csv.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash, randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';

const BASE = process.env.QA_BASE ?? 'http://localhost:3001';
const envFile = (() => { try { return readFileSync(new URL('../../apps/api/.env', import.meta.url), 'utf8'); } catch { return ''; } })();
const envVal = (k) => (envFile.match(new RegExp(`^${k}=(.*)$`, 'm')) ?? [])[1]?.trim();
const DEMO_PW = process.env.QA_DEMO_PW ?? envVal('DEMO_PASSWORD');
const ADMIN_PW = process.env.QA_ADMIN_PW ?? envVal('ADMIN_PASSWORD');
if (!DEMO_PW || !ADMIN_PW) { console.error('missing passwords'); process.exit(2); }

const results = [];
const H = { 'content-type': 'application/json', 'x-requested-with': 'vhg-qc' };

async function req(cookie, method, path, body, extra = {}) {
  const headers = { ...(body !== undefined && typeof body !== 'string' && !(body instanceof FormData) ? H : { 'x-requested-with': 'vhg-qc' }), ...(cookie ? { cookie } : {}), ...extra };
  const t0 = performance.now();
  const r = await fetch(BASE + path, { method, headers, body: body === undefined ? undefined : body instanceof FormData || typeof body === 'string' ? body : JSON.stringify(body) });
  const ms = performance.now() - t0;
  const text = await r.text();
  let json = null; try { json = JSON.parse(text); } catch { /* not json */ }
  return { status: r.status, json, text, headers: r.headers, ms };
}
async function login(username, password) {
  const r = await req(null, 'POST', '/api/v1/auth/login', { username, password });
  const sc = r.headers.get('set-cookie') ?? '';
  return { r, cookie: (sc.match(/vhg_sid=[^;]+/) ?? [''])[0], setCookie: sc };
}
const push = (cookie, mutations) => req(cookie, 'POST', '/api/v1/sync/push', { mutations });
const mut = (collection, id, op, baseVersion, data, fields) => ({ mutationId: randomUUID(), collection, id, op, baseVersion, data, fields: fields ?? (data ? Object.keys(data) : undefined) });

async function check(id, title, fn) {
  try {
    const { pass, actual, status } = await fn();
    const st = status ?? (pass ? 'PASS' : 'FAIL');
    results.push({ id, title, status: st, actual });
    console.log(`${st.padEnd(7)} ${id} ${title}${st !== 'PASS' ? '  → ' + actual : ''}`);
  } catch (e) {
    results.push({ id, title, status: 'FAIL', actual: 'exception: ' + e.message });
    console.log(`FAIL    ${id} ${title}  → exception ${e.message}`);
  }
}

// ── state helpers ──
async function pullAll(cookie) {
  const out = new Map(); let cursor = '0';
  for (;;) {
    const r = await req(cookie, 'GET', `/api/v1/sync/pull?cursor=${cursor}&limit=1000`);
    if (!r.json?.changes) throw new Error("pull " + r.status + " " + r.text.slice(0, 200));
    for (const c of r.json.changes) out.set(`${c.collection}/${c.id}`, c);
    cursor = r.json.cursor; if (!r.json.hasMore) break;
  }
  return out;
}

const pngOf = async (w, h, color = { r: 200, g: 30, b: 30 }) => {
  const require = createRequire(new URL('../../apps/api/package.json', import.meta.url));
  const sharp = require('sharp');
  return sharp({ create: { width: w, height: h, channels: 3, background: color } }).png().toBuffer();
};
const sha = (b) => createHash('sha256').update(b).digest('hex');
function uploadForm(buf, entityType, entityId, checksum, filename = 'a.png', type = 'image/png') {
  const f = new FormData();
  f.append('entityType', entityType); f.append('entityId', entityId); f.append('checksum', checksum ?? sha(buf));
  f.append('file', new Blob([buf], { type }), filename);
  return f;
}

// ════════════════════════════════════════════════════════════
const S = {};
await check('QA-AUTH-01', 'Login hợp lệ trả 200 + cookie HttpOnly, SameSite=Lax', async () => {
  const l = await login('qc1', DEMO_PW); S.qc1 = l.cookie;
  return { pass: l.r.status === 200 && /HttpOnly/i.test(l.setCookie) && /SameSite=Lax/i.test(l.setCookie) && !('passwordHash' in (l.r.json?.user ?? {})), actual: `${l.r.status} ${l.setCookie.replace(/vhg_sid=[^;]+/, 'vhg_sid=***')}` };
});
S.qc2 = (await login('qc2', DEMO_PW)).cookie;
S.qc3 = (await login('qc3', DEMO_PW)).cookie;
S.lead = (await login('lead1', DEMO_PW)).cookie;
S.mer = (await login('mer1', DEMO_PW)).cookie;
S.admin = (await login('admin', ADMIN_PW)).cookie;

await check('QA-AUTH-02', 'Sai mật khẩu / user không tồn tại → 401 cùng thông điệp chung', async () => {
  const a = await login('qc1', 'wrong-password'); const b = await login('no-such-user', 'wrong-password');
  return { pass: a.r.status === 401 && b.r.status === 401 && a.r.json.error.message === b.r.json.error.message, actual: `${a.r.status}/${b.r.status} "${a.r.json?.error?.message}" vs "${b.r.json?.error?.message}"` };
});
await check('QA-AUTH-03', 'Body rỗng / thiếu trường → 400', async () => {
  const a = await req(null, 'POST', '/api/v1/auth/login', {}); const b = await req(null, 'POST', '/api/v1/auth/login', { username: '', password: 'x' });
  return { pass: a.status === 400 && b.status === 400, actual: `${a.status}/${b.status}` };
});
await check('QA-AUTH-04', 'Tên đăng nhập không phân biệt hoa thường (QC1)', async () => {
  const l = await login('  QC1 ', DEMO_PW); return { pass: l.r.status === 200, actual: String(l.r.status) };
});
await check('QA-AUTH-05', 'Mật khẩu 10.000 ký tự / Unicode tiếng Việt → 400/401, không 500', async () => {
  const a = await login('qc1', 'x'.repeat(10000)); const b = await login('Nguyễn Văn Á', 'mật khẩu có dấu 🚀');
  return { pass: a.r.status === 400 && b.r.status === 401, actual: `${a.r.status}/${b.r.status}` };
});
await check('QA-AUTH-06', '/me: không cookie / cookie giả / cookie quá dài → 401', async () => {
  const a = await req(null, 'GET', '/api/v1/auth/me'); const b = await req('vhg_sid=abc', 'GET', '/api/v1/auth/me'); const c = await req('vhg_sid=' + 'a'.repeat(500), 'GET', '/api/v1/auth/me');
  return { pass: [a, b, c].every((x) => x.status === 401), actual: `${a.status}/${b.status}/${c.status}` };
});
await check('QA-AUTH-07', 'Đăng xuất thu hồi phiên: cookie cũ → 401', async () => {
  const l = await login('qc3', DEMO_PW); await req(l.cookie, 'POST', '/api/v1/auth/logout', {});
  const me = await req(l.cookie, 'GET', '/api/v1/auth/me'); return { pass: me.status === 401, actual: String(me.status) };
});
await check('QA-AUTH-08', 'Đổi mật khẩu: sai mật khẩu hiện tại / mật khẩu mới < 8 ký tự → 400', async () => {
  const a = await req(S.qc2, 'POST', '/api/v1/auth/change-password', { current: 'nope-nope', next: 'abcdefgh1' });
  const b = await req(S.qc2, 'POST', '/api/v1/auth/change-password', { current: DEMO_PW, next: 'short' });
  return { pass: a.status === 400 && b.status === 400, actual: `${a.status}/${b.status}` };
});
await check('QA-AUTH-09', 'Admin khoá user → phiên đang mở bị vô hiệu, không login được; mở khoá lại OK', async () => {
  const l = await login('qc5', DEMO_PW);
  const p = await req(S.admin, 'PATCH', '/api/v1/admin/users/qc5', { active: false });
  const me = await req(l.cookie, 'GET', '/api/v1/auth/me'); const l2 = await login('qc5', DEMO_PW);
  await req(S.admin, 'PATCH', '/api/v1/admin/users/qc5', { active: true }); const l3 = await login('qc5', DEMO_PW);
  return { pass: p.status === 200 && me.status === 401 && l2.r.status === 401 && l3.r.status === 200, actual: `patch ${p.status}, me ${me.status}, login-locked ${l2.r.status}, login-unlocked ${l3.r.status}` };
});
await check('QA-CSRF-01', 'POST thiếu header X-Requested-With → 403 csrf', async () => {
  const r = await fetch(BASE + '/api/v1/sync/push', { method: 'POST', headers: { cookie: S.qc1, 'content-type': 'application/json' }, body: '{"mutations":[]}' });
  return { pass: r.status === 403, actual: String(r.status) };
});

// ── data scope ──
const all = await pullAll(S.admin);
const insp = (id) => all.get('inspections/' + id);
await check('QA-SCOPE-01', 'QC1 chỉ nhận phiếu được giao/được theo dõi', async () => {
  const m = await pullAll(S.qc1); const ids = [...m.keys()].filter((k) => k.startsWith('inspections/')).map((k) => k.split('/')[1]).sort();
  const bad = ids.filter((i) => { const d = insp(i)?.data; return d && d.assignedTo !== 'qc1' && !(d.followers ?? []).includes('qc1'); });
  return { pass: ids.length > 0 && bad.length === 0, actual: `${ids.length} phiếu, ngoài phạm vi: ${bad.join(',') || 'không'}` };
});
await check('QA-SCOPE-02', 'Merchandiser chỉ thấy phiếu mình theo dõi; không thấy CAPA/loads ngoài phạm vi', async () => {
  const m = await pullAll(S.mer); const ids = [...m.keys()].filter((k) => k.startsWith('inspections/')).map((k) => k.split('/')[1]);
  const bad = ids.filter((i) => !(insp(i)?.data?.followers ?? []).includes('mer1'));
  const loads = [...m.keys()].filter((k) => k.startsWith('loads/'));
  return { pass: bad.length === 0 && loads.length === 0, actual: `${ids.length} phiếu (${ids.join(',')}), ngoài phạm vi: ${bad.length}, loads: ${loads.length}` };
});
await check('QA-SCOPE-03', 'Danh bạ users trong pull không lộ username/passwordHash', async () => {
  const u = [...(await pullAll(S.qc1)).values()].filter((c) => c.collection === 'users');
  const leaked = u.filter((c) => c.data && ('passwordHash' in c.data || 'username' in c.data));
  return { pass: u.length > 0 && leaked.length === 0, actual: `${u.length} users, lộ: ${leaked.length}` };
});
await check('QA-SCOPE-04', 'Tham số pull độc hại (cursor SQL, limit lớn) → 400', async () => {
  const a = await req(S.qc1, 'GET', "/api/v1/sync/pull?cursor=1;DROP%20TABLE%20users"); const b = await req(S.qc1, 'GET', '/api/v1/sync/pull?limit=100000');
  const c = await req(S.qc1, 'GET', '/api/v1/sync/pull?cursor=99999999999999999999');
  return { pass: a.status === 400 && b.status === 400 && c.status === 400, actual: `${a.status}/${b.status}/${c.status}` };
});

// ── push rules ──
const res0 = (r) => r.json?.results?.[0] ?? { status: 'http_' + r.status, message: r.text.slice(0, 120) };
await check('QA-PUSH-01', 'QC tạo phiếu kiểm tra → rejected forbidden', async () => {
  const x = res0(await push(S.qc1, [mut('inspections', 'QA-INS-QC', 'upsert', 0, { id: 'QA-INS-QC', type: 'WW', status: 'pending', poId: 'PO-48150', assignedTo: 'qc1', createdBy: 'qc1' })]));
  return { pass: x.status === 'rejected' && x.code === 'forbidden', actual: `${x.status} ${x.code ?? ''}` };
});
await check('QA-PUSH-02', 'QC chuyển phiếu pending → approved (bỏ bước) → rejected', async () => {
  const c = insp('INS-006'); const x = res0(await push(S.qc1, [mut('inspections', 'INS-006', 'upsert', c.version, { status: 'approved' })]));
  return { pass: x.status === 'rejected', actual: `${x.status} ${x.message ?? ''}` };
});
await check('QA-PUSH-03', 'QC1 sửa phiếu của QC2 (IDOR) → rejected', async () => {
  const c = insp('INS-007'); const x = res0(await push(S.qc1, [mut('inspections', 'INS-007', 'upsert', c.version, { notes: 'hijack' })]));
  return { pass: x.status === 'rejected', actual: `${x.status} ${x.code ?? ''}` };
});
await check('QA-PUSH-04', 'Luồng chuẩn: QC pending→draft→submitted; Lead duyệt; approvedAt do server đóng dấu', async () => {
  let v = insp('INS-006').version;
  const a = res0(await push(S.qc1, [mut('inspections', 'INS-006', 'upsert', v, { status: 'draft' })])); v = a.version;
  const b = res0(await push(S.qc1, [mut('inspections', 'INS-006', 'upsert', v, { status: 'submitted', submittedAt: new Date().toISOString() })])); v = b.version;
  const c = res0(await push(S.lead, [mut('inspections', 'INS-006', 'upsert', v, { status: 'approved', approvedAt: '2000-01-01T00:00:00Z' })]));
  const stamped = c.data?.approvedAt && !c.data.approvedAt.startsWith('2000');
  return { pass: a.status === 'applied' && b.status === 'applied' && c.status === 'applied' && stamped, actual: `${a.status}/${b.status}/${c.status} approvedAt=${c.data?.approvedAt}` };
});
await check('QA-PUSH-05', 'QC sửa nội dung phiếu đã duyệt → rejected', async () => {
  const c = insp('INS-003'); const x = res0(await push(S.qc1, [mut('inspections', 'INS-003', 'upsert', c.version, { notes: 'edit after approve' })]));
  return { pass: x.status === 'rejected', actual: `${x.status} ${x.message ?? ''}` };
});
await check('QA-PUSH-06', 'QC xoá/sửa lịch sử phiếu (history) → rejected', async () => {
  const c = insp('INS-PIG-DOVE'); const h = c.data.history ?? [];
  const x = res0(await push(S.qc1, [mut('inspections', 'INS-PIG-DOVE', 'upsert', c.version, { history: h.length ? h.slice(1) : [{ forged: true }] })]));
  const ok = h.length ? x.status === 'rejected' : x.status === 'applied';
  return { pass: ok, status: h.length ? undefined : 'BLOCKED', actual: `history len ${h.length} → ${x.status} ${x.message ?? ''}` };
});
await check('QA-PUSH-07', 'Merchandiser: chỉ được đổi followers; đổi trạng thái → rejected', async () => {
  const c = insp('INS-001');
  const a = res0(await push(S.mer, [mut('inspections', 'INS-001', 'upsert', c.version, { followers: ['mer1', 'lead1'] })]));
  const b = res0(await push(S.mer, [mut('inspections', 'INS-001', 'upsert', a.version ?? c.version, { status: 'approved' })]));
  return { pass: a.status === 'applied' && b.status === 'rejected', actual: `followers ${a.status}, status ${b.status}` };
});
await check('QA-PUSH-08', 'Collection không cho ghi (users/pos) → rejected', async () => {
  const x = res0(await push(S.admin, [mut('users', 'qc1', 'upsert', 1, { role: 'admin' })]));
  const y = res0(await push(S.admin, [mut('pos', 'PO-48150', 'upsert', 1, { qty: 1 })]));
  return { pass: x.status === 'rejected' && y.status === 'rejected', actual: `${x.status}/${y.status}` };
});
await check('QA-PUSH-09', 'ID chứa ký tự SQL injection → 400', async () => {
  const r = await push(S.lead, [mut('inspections', "x' OR 1=1--", 'upsert', 0, { type: 'WW' })]);
  return { pass: r.status === 400, actual: String(r.status) };
});
await check('QA-PUSH-10', '> 200 mutation / lô → 400', async () => {
  const r = await push(S.qc1, Array.from({ length: 201 }, (_, i) => mut('notifications', 'QA-N-' + i, 'upsert', 0, { to: 'qc1', by: 'qc1' })));
  return { pass: r.status === 400, actual: String(r.status) };
});
await check('QA-PUSH-11', 'Lead tạo phiếu loại không hợp lệ / PO không tồn tại / assignee không tồn tại → rejected invalid', async () => {
  const a = res0(await push(S.lead, [mut('inspections', 'QA-BAD-1', 'upsert', 0, { type: 'XXX', status: 'pending', poId: 'PO-48150' })]));
  const b = res0(await push(S.lead, [mut('inspections', 'QA-BAD-2', 'upsert', 0, { type: 'WW', status: 'pending', poId: 'NO-SUCH-PO' })]));
  const c = res0(await push(S.lead, [mut('inspections', 'QA-BAD-3', 'upsert', 0, { type: 'WW', status: 'pending', poId: 'PO-48150', assignedTo: 'ghost' })]));
  return { pass: [a, b, c].every((x) => x.status === 'rejected' && x.code === 'invalid'), actual: [a, b, c].map((x) => `${x.status}:${x.code}`).join(' ') };
});
await check('QA-PUSH-12', 'Lead tạo phiếu với dueDate sai định dạng → không 500, giá trị được kiểm soát', async () => {
  const r = await push(S.lead, [mut('inspections', 'QA-DUE-1', 'upsert', 0, { type: 'WW', status: 'pending', poId: 'PO-48150', assignedTo: 'qc1', createdBy: 'lead1', dueDate: '31/02/2026' })]);
  const x = res0(r);
  return { pass: r.status === 200 && x.status === 'rejected', status: r.status === 200 && x.status === 'applied' ? 'FAIL' : undefined, actual: `${r.status} ${x.status} (payload dueDate giữ "31/02/2026", cột due_date = NULL nếu applied)` };
});
await check('QA-PUSH-13', 'Lead duyệt thẳng phiếu pending (bỏ bước nộp) → rejected', async () => {
  const c = insp('INS-007'); const x = res0(await push(S.lead, [mut('inspections', 'INS-007', 'upsert', c.version, { status: 'approved' })]));
  return { pass: x.status === 'rejected', actual: `${x.status} ${x.message ?? ''}` };
});
await check('QA-PUSH-14', 'Lead trả lại phiếu không có lý do → rejected', async () => {
  const c = insp('INS-002'); const x = res0(await push(S.lead, [mut('inspections', 'INS-002', 'upsert', c.version, { status: 'rejected', rejectReason: '   ' })]));
  return { pass: x.status === 'rejected', actual: `${x.status} ${x.message ?? ''}` };
});
await check('QA-PUSH-15', 'QC tạo NCR: trạng thái closed → invalid; createdBy người khác → forbidden; hợp lệ → applied', async () => {
  const a = res0(await push(S.qc1, [mut('ncrs', 'QA-NCR-A', 'upsert', 0, { status: 'closed', createdBy: 'qc1', poId: 'PO-48150', severity: 'minor' })]));
  const b = res0(await push(S.qc1, [mut('ncrs', 'QA-NCR-B', 'upsert', 0, { status: 'open', createdBy: 'qc2', poId: 'PO-48150', severity: 'minor' })]));
  const c = res0(await push(S.qc1, [mut('ncrs', 'QA-NCR-C', 'upsert', 0, { status: 'open', createdBy: 'qc1', poId: 'PO-48150', severity: 'major', desc: 'Lỗi bề mặt <b>x</b>' })]));
  S.ncrC = c;
  return { pass: a.code === 'invalid' && b.code === 'forbidden' && c.status === 'applied', actual: `${a.status}:${a.code} / ${b.status}:${b.code} / ${c.status}` };
});
await check('QA-PUSH-16', 'QC tự đóng NCR của mình / xoá NCR → forbidden', async () => {
  const a = res0(await push(S.qc1, [mut('ncrs', 'QA-NCR-C', 'upsert', S.ncrC.version, { status: 'closed' })]));
  const b = res0(await push(S.qc1, [mut('ncrs', 'QA-NCR-C', 'delete', S.ncrC.version)]));
  return { pass: a.code === 'forbidden' && b.code === 'forbidden', actual: `${a.status}:${a.code} / ${b.status}:${b.code}` };
});
await check('QA-PUSH-17', 'QC ghi CAPA / shipExceptions → forbidden', async () => {
  const a = res0(await push(S.qc1, [mut('capas', 'QA-CAPA', 'upsert', 0, { ncrId: 'QA-NCR-C', status: 'open' })]));
  const b = res0(await push(S.qc1, [mut('shipExceptions', 'PO-48150', 'upsert', 0, { reason: 'x' })]));
  return { pass: a.code === 'forbidden' && b.code === 'forbidden', actual: `${a.code}/${b.code}` };
});
await check('QA-PUSH-18', 'Chuỗi XSS lưu nguyên văn (escape là trách nhiệm UI) & trả về đúng', async () => {
  const pl = '<img src=x onerror=alert(1)>"\'&';
  const x = res0(await push(S.lead, [mut('ncrs', 'QA-NCR-XSS', 'upsert', 0, { status: 'open', createdBy: 'lead1', poId: 'PO-48150', severity: 'minor', desc: pl, title: pl })]));
  return { pass: x.status === 'applied' && x.data.desc === pl, actual: x.status };
});
await check('QA-PUSH-19', 'Bản ghi > 2 MB / ảnh base64 nhúng → rejected', async () => {
  const a = await push(S.lead, [mut('ncrs', 'QA-NCR-BIG', 'upsert', 0, { status: 'open', createdBy: 'lead1', poId: 'PO-48150', desc: 'x'.repeat(2_100_000) })]);
  const b = res0(await push(S.lead, [mut('ncrs', 'QA-NCR-B64', 'upsert', 0, { status: 'open', createdBy: 'lead1', poId: 'PO-48150', photos: ['data:image/png;base64,AAAA'] })]));
  const ax = res0(a);
  return { pass: (ax.status === 'rejected' || a.status === 413) && b.status === 'rejected', actual: `${a.status} ${ax.status} / ${b.status}` };
});
await check('QA-PUSH-20', 'QC sửa load không được giao → forbidden', async () => {
  const l = [...all.values()].find((c) => c.collection === 'loads' && c.data?.assignedTo !== 'qc1');
  if (!l) return { status: 'BLOCKED', actual: 'không có load mẫu' };
  const x = res0(await push(S.qc1, [mut('loads', l.id, 'upsert', l.version, { status: 'done' })]));
  return { pass: x.code === 'forbidden', actual: `${l.id}: ${x.status}:${x.code}` };
});
await check('QA-PUSH-21', 'QC "hồi sinh" NCR đã bị Lead xoá bằng upsert baseVersion mới', async () => {
  const d = res0(await push(S.lead, [mut('ncrs', 'QA-NCR-C', 'delete', S.ncrC.version)]));
  const x = res0(await push(S.qc1, [mut('ncrs', 'QA-NCR-C', 'upsert', d.version, { status: 'open', createdBy: 'qc1', poId: 'PO-48150', severity: 'major', desc: 'resurrected' })]));
  return { pass: x.status !== 'applied', actual: `lead delete ${d.status}, QC re-upsert → ${x.status} ${x.code ?? ''}` };
});

// ── idempotency & concurrency ──
await check('QA-IDEM-01', 'Gửi lại cùng mutationId → áp dụng đúng 1 lần', async () => {
  const c = insp('INS-FIN-48151'); const m = mut('inspections', 'INS-FIN-48151', 'upsert', c.version, { notes: 'idem ' + Date.now() });
  const a = res0(await push(S.qc1, [m])); const b = res0(await push(S.qc1, [m]));
  return { pass: a.status === 'applied' && b.status === 'applied' && a.version === b.version, actual: `v${a.version} / v${b.version}` };
});
await check('QA-IDEM-02', 'User khác gửi lại mutationId của người khác → không được nhận kết quả/dữ liệu của họ', async () => {
  const c = insp('INS-DIR-96-TODAY'); const m = mut('inspections', 'INS-DIR-96-TODAY', 'upsert', c.version, { notes: 'secret note of qc1' });
  await push(S.qc1, [m]);
  const x = res0(await push(S.qc2, [m])); // qc2 is NOT in scope of this inspection
  const leaked = x.status === 'applied' && JSON.stringify(x.data ?? '').includes('secret note of qc1');
  return { pass: !leaked, actual: `qc2 replay → ${x.status}; dữ liệu phiếu của qc1 bị trả cho qc2: ${leaked}` };
});
await check('QA-CONC-01', '10 request đồng thời sửa cùng 1 trường cùng baseVersion → đúng 1 applied, 9 conflict', async () => {
  const c = [...(await pullAll(S.admin)).values()].find((x) => x.collection === 'inspections' && x.data?.assignedTo === 'qc1' && ['pending', 'draft'].includes(x.data?.status) && !['INS-006', 'INS-FIN-48151', 'INS-DIR-96-TODAY'].includes(x.id));
  const rs = await Promise.all(Array.from({ length: 10 }, (_, i) => push(S.qc1, [mut('inspections', c.id, 'upsert', c.version, { notes: 'race ' + i })])));
  const st = rs.map((r) => res0(r).status); const ap = st.filter((s) => s === 'applied').length, cf = st.filter((s) => s === 'conflict').length;
  return { pass: ap === 1 && cf === 9, actual: `applied=${ap} conflict=${cf} other=${10 - ap - cf}` };
});
await check('QA-CONC-02', '5 request đồng thời sửa 5 trường khác nhau → tất cả applied, không mất dữ liệu', async () => {
  const c = (await pullAll(S.admin)).get('inspections/INS-WW-C2B');
  const rs = await Promise.all(Array.from({ length: 5 }, (_, i) => push(S.qc2, [mut('inspections', c.id, 'upsert', c.version, { ['qaField' + i]: i })])));
  const after = (await pullAll(S.admin)).get('inspections/INS-WW-C2B').data;
  const all5 = [0, 1, 2, 3, 4].every((i) => after['qaField' + i] === i);
  return { pass: rs.every((r) => res0(r).status === 'applied') && all5, actual: rs.map((r) => res0(r).status).join(',') + ` merged=${all5}` };
});
await check('QA-CONF-01', 'QC2 đánh dấu xử lý conflict của QC1 → 403', async () => {
  const l = await req(S.qc1, 'GET', '/api/v1/sync/conflicts'); const cid = l.json.conflicts[0]?.id;
  if (!cid) return { status: 'BLOCKED', actual: 'không có conflict' };
  const x = await req(S.qc2, 'POST', `/api/v1/sync/conflicts/${cid}/resolve`, { resolution: 'keep_local' });
  return { pass: x.status === 403, actual: String(x.status) };
});

// ── attachments ──
const png = await pngOf(64, 48);
await check('QA-ATT-01', 'Merchandiser upload ảnh → 403', async () => {
  const r = await req(S.mer, 'PUT', '/api/v1/attachments/' + randomUUID(), uploadForm(png, 'inspections', 'INS-001'));
  return { pass: r.status === 403, actual: String(r.status) };
});
await check('QA-ATT-02', 'Upload file không phải ảnh (đổi đuôi .png) → 422', async () => {
  const fake = Buffer.from('<?php echo 1; ?>'.repeat(10));
  const r = await req(S.qc1, 'PUT', '/api/v1/attachments/' + randomUUID(), uploadForm(fake, 'inspections', 'INS-DIR-96-TODAY', undefined, 'evil.png'));
  return { pass: r.status === 422, actual: `${r.status} ${r.json?.error?.code}` };
});
await check('QA-ATT-03', 'Sai checksum → 422', async () => {
  const r = await req(S.qc1, 'PUT', '/api/v1/attachments/' + randomUUID(), uploadForm(png, 'inspections', 'INS-DIR-96-TODAY', '0'.repeat(64)));
  return { pass: r.status === 422, actual: `${r.status} ${r.json?.error?.code}` };
});
const attId = randomUUID();
await check('QA-ATT-04', 'QC1 upload ảnh hợp lệ vào phiếu của mình → 201; tải full & thumb → 200', async () => {
  const r = await req(S.qc1, 'PUT', '/api/v1/attachments/' + attId, uploadForm(png, 'inspections', 'INS-DIR-96-TODAY'));
  const f = await req(S.qc1, 'GET', `/files/${attId}/full`); const t = await req(S.qc1, 'GET', `/files/${attId}/thumb`);
  const again = await req(S.qc1, 'PUT', '/api/v1/attachments/' + attId, uploadForm(png, 'inspections', 'INS-DIR-96-TODAY'));
  return { pass: r.status === 201 && f.status === 200 && t.status === 200 && again.json?.duplicate === true, actual: `${r.status}/${f.status}/${t.status} retry-duplicate=${again.json?.duplicate}` };
});
await check('QA-ATT-05', 'QC2 tải ảnh của phiếu QC1 → 404; không cookie → 401', async () => {
  const a = await req(S.qc2, 'GET', `/files/${attId}/full`); const b = await req(null, 'GET', `/files/${attId}/full`);
  return { pass: a.status === 404 && b.status === 401, actual: `${a.status}/${b.status}` };
});
await check('QA-ATT-06', 'IDOR: QC2 tự tạo NCR chứa URL ảnh của phiếu QC1 → vẫn không được xem ảnh', async () => {
  const x = res0(await push(S.qc2, [mut('ncrs', 'QA-NCR-STEAL', 'upsert', 0, { status: 'open', createdBy: 'qc2', poId: 'PO-48151', severity: 'minor', photos: [`/files/${attId}/full`] })]));
  const g = await req(S.qc2, 'GET', `/files/${attId}/full`);
  return { pass: g.status === 404, actual: `NCR push ${x.status}; GET ảnh của QC1 bởi QC2 → ${g.status}` };
});
await check('QA-ATT-07', 'Dùng lại attachment id cho bản ghi khác → 409', async () => {
  const r = await req(S.qc1, 'PUT', '/api/v1/attachments/' + attId, uploadForm(png, 'inspections', 'INS-006'));
  return { pass: r.status === 409, actual: String(r.status) };
});
await check('QA-ATT-08', 'entityId path traversal "../../etc" / entityType lạ → 400', async () => {
  const a = await req(S.qc1, 'PUT', '/api/v1/attachments/' + randomUUID(), uploadForm(png, 'inspections', '../../etc/passwd'));
  const b = await req(S.qc1, 'PUT', '/api/v1/attachments/' + randomUUID(), uploadForm(png, 'users', 'qc1'));
  const c = await req(S.qc1, 'GET', '/files/..%2F..%2Fpackage.json/full');
  return { pass: a.status === 400 && b.status === 400 && c.status === 404, actual: `${a.status}/${b.status}/${c.status}` };
});
await check('QA-ATT-09', 'Ảnh "bom giải nén" 8000×7000 px (56 MP > giới hạn 50 MP) → 422, server không treo', async () => {
  const big = await pngOf(8000, 7000);
  const t0 = Date.now(); const r = await req(S.qc1, 'PUT', '/api/v1/attachments/' + randomUUID(), uploadForm(big, 'inspections', 'INS-DIR-96-TODAY'));
  return { pass: r.status === 422, actual: `${r.status} ${r.json?.error?.message ?? ''} (${big.length} bytes, ${Date.now() - t0} ms)` };
});
await check('QA-ATT-10', 'File > 25 MB → 413', async () => {
  const r = await req(S.qc1, 'PUT', '/api/v1/attachments/' + randomUUID(), uploadForm(Buffer.alloc(26 * 1024 * 1024, 1), 'inspections', 'INS-DIR-96-TODAY'));
  return { pass: r.status === 413, actual: String(r.status) };
});

// ── admin ──
await check('QA-ADM-01', 'QC / Lead gọi API quản trị user, audit → 403', async () => {
  const a = await req(S.qc1, 'GET', '/api/v1/admin/users'); const b = await req(S.lead, 'GET', '/api/v1/admin/users'); const c = await req(S.lead, 'GET', '/api/v1/admin/audit');
  const d = await req(S.qc1, 'PATCH', '/api/v1/admin/users/qc1', { role: 'admin' });
  return { pass: [a, b, c, d].every((x) => x.status === 403), actual: [a, b, c, d].map((x) => x.status).join('/') };
});
await check('QA-ADM-02', 'Danh sách user (admin) không trả passwordHash', async () => {
  const r = await req(S.admin, 'GET', '/api/v1/admin/users');
  return { pass: r.status === 200 && !r.text.includes('scrypt$') && !r.text.includes('passwordHash'), actual: `${r.status}, ${r.json?.users?.length} users` };
});
await check('QA-ADM-03', 'Tạo user: mật khẩu yếu → 400; trùng username → 409; hợp lệ → 200', async () => {
  const a = await req(S.admin, 'POST', '/api/v1/admin/users', { username: 'qa.user', name: 'QA', role: 'qc', password: '123' });
  const b = await req(S.admin, 'POST', '/api/v1/admin/users', { username: 'qc1', name: 'dup', role: 'qc', password: 'abcdefgh12' });
  const c = await req(S.admin, 'POST', '/api/v1/admin/users', { username: 'qa.user' + Date.now() % 100000, name: 'Nguyễn Thị QA', role: 'qc', password: 'abcdefgh12' });
  return { pass: a.status === 400 && b.status === 409 && c.status === 200, actual: `${a.status}/${b.status}/${c.status}` };
});
await check('QA-ADM-04', 'Admin tự hạ quyền / tự khoá → 400; sửa user không tồn tại → 404', async () => {
  const a = await req(S.admin, 'PATCH', '/api/v1/admin/users/admin', { role: 'qc' }); const b = await req(S.admin, 'PATCH', '/api/v1/admin/users/admin', { active: false });
  const c = await req(S.admin, 'PATCH', '/api/v1/admin/users/ghost', { name: 'x' });
  return { pass: a.status === 400 && b.status === 400 && c.status === 404, actual: `${a.status}/${b.status}/${c.status}` };
});
await check('QA-ADM-05', 'PO: Lead upsert hợp lệ → 200, qty âm → 400, QC → 403; tổng qty = Σ dòng', async () => {
  const body = { product: 'QA Product', factory: 'F1', buyer: 'B1', etd: '2026-12-31', lines: [{ code: 'A', name: 'Bàn', qty: 10, unit: 'pcs' }, { code: 'B', name: 'Ghế', qty: 5, unit: 'pcs' }] };
  const a = await req(S.lead, 'PUT', '/api/v1/admin/pos/QA-PO-1', body);
  const b = await req(S.lead, 'PUT', '/api/v1/admin/pos/QA-PO-1', { ...body, lines: [{ code: 'A', name: 'x', qty: -1, unit: 'pcs' }] });
  const c = await req(S.qc1, 'PUT', '/api/v1/admin/pos/QA-PO-1', body);
  const po = (await pullAll(S.lead)).get('pos/QA-PO-1')?.data;
  return { pass: a.status === 200 && b.status === 400 && c.status === 403 && po?.qty === 15 && po?.etd === '2026-12-31', actual: `${a.status}/${b.status}/${c.status} qty=${po?.qty} etd=${po?.etd}` };
});
await check('QA-ADM-06', 'PO ngày ETD không tồn tại (2026-02-31) → 400', async () => {
  const r = await req(S.lead, 'PUT', '/api/v1/admin/pos/QA-PO-2', { product: 'x', factory: 'f', buyer: 'b', etd: '2026-02-31', lines: [] });
  const po = (await pullAll(S.lead)).get('pos/QA-PO-2')?.data;
  return { pass: r.status === 400, actual: `${r.status}, etd lưu = ${po?.etd}` };
});

// ── misc / hardening ──
await check('QA-MISC-01', 'Route không tồn tại → 404 JSON', async () => {
  const r = await req(S.qc1, 'GET', '/api/v1/nope'); return { pass: r.status === 404 && !!r.json, actual: String(r.status) };
});
await check('QA-MISC-02', 'JSON sai cú pháp → 400 (không 500, không lộ stack)', async () => {
  const r = await fetch(BASE + '/api/v1/auth/login', { method: 'POST', headers: H, body: '{"username":' });
  const t = await r.text(); return { pass: r.status === 400 && !/at .*\.ts:\d+/.test(t), actual: `${r.status} ${t.slice(0, 100)}` };
});
await check('QA-MISC-03', 'Body > 1 MB vào endpoint thường → 413', async () => {
  const r = await req(null, 'POST', '/api/v1/auth/login', { username: 'x', password: 'y', pad: 'z'.repeat(1_200_000) });
  return { pass: r.status === 413, actual: String(r.status) };
});
await check('QA-MISC-04', 'Security headers (nosniff, frame, HSTS, không x-powered-by)', async () => {
  const r = await req(null, 'GET', '/api/health'); const h = r.headers;
  const got = { nosniff: h.get('x-content-type-options'), frame: h.get('x-frame-options'), hsts: h.get('strict-transport-security'), xpb: h.get('x-powered-by') };
  return { pass: got.nosniff === 'nosniff' && !!got.frame && !!got.hsts && !got.xpb, actual: JSON.stringify(got) };
});
await check('QA-MISC-05', 'Swagger UI /api/docs không công khai khi chưa đăng nhập', async () => {
  const r = await req(null, 'GET', '/api/docs/json'); return { pass: r.status !== 200, actual: `${r.status} (${r.json?.paths ? Object.keys(r.json.paths).length + ' paths công khai' : ''})` };
});
await check('QA-MISC-06', 'Webhook khi chưa cấu hình secret → 503; sai token → 401/503', async () => {
  const r = await fetch(BASE + '/api/v1/webhooks/base-service/po?token=x', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
  return { pass: r.status === 503 || r.status === 401, actual: String(r.status) };
});
await check('QA-MISC-07', 'Health → 200 {db:true, storage:true}', async () => {
  const r = await req(null, 'GET', '/api/health'); return { pass: r.status === 200 && r.json.db && r.json.storage, actual: r.text };
});

const out = process.argv.includes('--out') ? process.argv[process.argv.indexOf('--out') + 1] : null;
const sum = results.reduce((a, r) => ((a[r.status] = (a[r.status] ?? 0) + 1), a), {});
console.log('\nSUMMARY', JSON.stringify(sum));
if (out) writeFileSync(out, JSON.stringify({ base: BASE, at: new Date().toISOString(), summary: sum, results }, null, 2));
