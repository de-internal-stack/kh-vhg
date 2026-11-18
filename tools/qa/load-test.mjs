#!/usr/bin/env node
/**
 * Minimal load test (no extra deps). NOT for production.
 *   QA_BASE=http://localhost:3000 node tools/qa/load-test.mjs [label]
 * Measures p50/p95/p99, throughput and error rate at 1/10/50/100 concurrent virtual users.
 */
import { readFileSync } from 'node:fs';
const BASE = process.env.QA_BASE ?? 'http://localhost:3000';
const env = readFileSync(new URL('../../apps/api/.env', import.meta.url), 'utf8');
const PW = process.env.QA_DEMO_PW ?? env.match(/^DEMO_PASSWORD=(.*)$/m)[1].trim();
const label = process.argv[2] ?? '';

async function login(u) {
  const r = await fetch(BASE + '/api/v1/auth/login', { method: 'POST', headers: { 'content-type': 'application/json', 'x-requested-with': 'vhg-qc' }, body: JSON.stringify({ username: u, password: PW }) });
  return (r.headers.get('set-cookie').match(/vhg_sid=[^;]+/) ?? [])[0];
}
const pct = (a, p) => a[Math.min(a.length - 1, Math.floor((p / 100) * a.length))];

async function run(name, cookie, path, vus, perVu) {
  const lat = []; let err = 0; let bytes = 0;
  const t0 = performance.now();
  await Promise.all(Array.from({ length: vus }, async (_, vu) => {
    const xff = '10.9.' + Math.floor(Math.random() * 250) + '.' + vu;
    for (let i = 0; i < perVu; i++) {
      const s = performance.now();
      try {
        const r = await fetch(BASE + path, { headers: { ...(cookie ? { cookie } : {}), 'x-forwarded-for': xff } });
        const b = await r.arrayBuffer(); bytes = b.byteLength;
        if (r.status !== 200) err++;
      } catch { err++; }
      lat.push(performance.now() - s);
    }
  }));
  const dur = (performance.now() - t0) / 1000;
  lat.sort((a, b) => a - b);
  const row = { label, name, vus, requests: lat.length, p50: +pct(lat, 50).toFixed(1), p95: +pct(lat, 95).toFixed(1), p99: +pct(lat, 99).toFixed(1), rps: +(lat.length / dur).toFixed(1), errorRate: +(err / lat.length * 100).toFixed(2), respKB: +(bytes / 1024).toFixed(1) };
  console.log(JSON.stringify(row));
  return row;
}

const lead = await login('lead1'); const qc = await login('qc1');
for (const vus of [1, 10, 50, 100]) {
  const per = vus === 1 ? 30 : Math.max(3, Math.ceil(300 / vus));
  await run('health', null, '/api/health', vus, per);
  await run('me', lead, '/api/v1/auth/me', vus, per);
  await run('pull-full lead', lead, '/api/v1/sync/pull?cursor=0&limit=500', vus, per);
  await run('pull-full qc (scope SQL)', qc, '/api/v1/sync/pull?cursor=0&limit=500', vus, per);
}
