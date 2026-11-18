#!/usr/bin/env node
/** Measure a full initial sync (paginated pull from cursor 0) per user.  QA_BASE=http://localhost:3000 node tools/qa/fullsync.mjs lead1 qc1 */
import { readFileSync } from 'node:fs';
const B = process.env.QA_BASE ?? 'http://localhost:3000';
const PW = process.env.QA_DEMO_PW ?? readFileSync(new URL('../../apps/api/.env', import.meta.url), 'utf8').match(/^DEMO_PASSWORD=(.*)$/m)[1].trim();
for (const [i, u] of (process.argv.slice(2).length ? process.argv.slice(2) : ['lead1', 'qc1']).entries()) {
  const xff = { 'x-forwarded-for': `10.8.0.${i + 1}` };
  const r = await fetch(B + '/api/v1/auth/login', { method: 'POST', headers: { 'content-type': 'application/json', 'x-requested-with': 'vhg-qc', ...xff }, body: JSON.stringify({ username: u, password: PW }) });
  const c = r.headers.get('set-cookie').match(/vhg_sid=[^;]+/)[0];
  let cur = '0', n = 0, pages = 0, bytes = 0, worst = 0; const t = performance.now();
  for (;;) {
    const s = performance.now();
    const x = await fetch(`${B}/api/v1/sync/pull?cursor=${cur}&limit=500`, { headers: { cookie: c, ...xff } });
    const tx = await x.text(); if (x.status !== 200) throw new Error(`${x.status} ${tx.slice(0, 200)}`);
    worst = Math.max(worst, performance.now() - s); bytes += tx.length;
    const j = JSON.parse(tx); n += j.changes.length; pages++; cur = j.cursor; if (!j.hasMore) break;
  }
  console.log(JSON.stringify({ user: u, records: n, pages, MB: +(bytes / 1048576).toFixed(1), totalMs: Math.round(performance.now() - t), worstPageMs: Math.round(worst) }));
}
