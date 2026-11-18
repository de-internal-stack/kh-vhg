#!/usr/bin/env node
/** Verify VULN-01..04 reported by the security audit session (docs/security). Read-mostly; run on vhgqc_qa after reset-demo. */
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
const B = process.env.QA_BASE ?? 'http://localhost:3000';
const PW = readFileSync(new URL('../../apps/api/.env', import.meta.url), 'utf8').match(/^DEMO_PASSWORD=(.*)$/m)[1].trim();
const H = { 'content-type': 'application/json', 'x-requested-with': 'vhg-qc', 'x-forwarded-for': '10.6.0.1' };
async function login(u) { const r = await fetch(B + '/api/v1/auth/login', { method: 'POST', headers: H, body: JSON.stringify({ username: u, password: PW }) }); return r.headers.get('set-cookie').match(/vhg_sid=[^;]+/)[0]; }
const push = async (c, m) => (await (await fetch(B + '/api/v1/sync/push', { method: 'POST', headers: { ...H, cookie: c }, body: JSON.stringify({ mutations: [m] }) })).json()).results[0];
const pullIds = async (c) => { const j = await (await fetch(B + '/api/v1/sync/pull?limit=1000', { headers: { ...H, cookie: c } })).json(); return new Set(j.changes.filter((x) => x.collection === 'inspections').map((x) => x.id)); };

const qc2 = await login('qc2');
const target = 'INS-006'; // assigned to qc1, not followed by qc2
console.log('qc2 sees target before:', (await pullIds(qc2)).has(target));
// A: stale-version conflict leaks serverData of an out-of-scope record
const a = await push(qc2, { mutationId: randomUUID(), collection: 'inspections', id: target, op: 'upsert', baseVersion: 0, fields: ['notes'], data: { notes: 'probe' } });
console.log('A conflict-read:', a.status, 'serverData leaked:', !!a.serverData, a.serverData ? Object.keys(a.serverData).slice(0, 8).join(',') : '');
// B: anyone may add themselves as follower of any inspection → gains read scope
const ver = a.serverVersion ?? 1;
const b = await push(qc2, { mutationId: randomUUID(), collection: 'inspections', id: target, op: 'upsert', baseVersion: ver, fields: ['followers'], data: { followers: ['qc2'] } });
console.log('B self-follow:', b.status, b.code ?? '', '→ qc2 sees target after:', (await pullIds(qc2)).has(target));
