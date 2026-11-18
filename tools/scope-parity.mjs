import { chromium } from '@playwright/test';
import { pathToFileURL } from 'node:url';
const PROTO = pathToFileURL('D:/_app_qc_vhg/vhg-qc.html').href;
const ROLES = [['admin', 'admin1'], ['lead', 'lead1'], ['qc', 'qc1'], ['qc', 'qc2'], ['qc', 'qc4'], ['mer', 'mer1']];
const grab = () => ({
  ins: window.visInspections().map((i) => i.id).sort(),
  ncr: window.visNCRs().map((i) => i.id).sort(),
  po: window.visPOs().map((i) => i.id).sort(),
  capa: (window.__vhg ? window.__vhg.getDB() : DB).capas.map((c) => c.id).sort(), // eslint-disable-line no-undef
  loads: (window.__vhg ? window.__vhg.getDB() : DB).loads.map((c) => c.id).sort(), // eslint-disable-line no-undef
  notif: window.myNotifs().length,
});
const b = await chromium.launch();
for (const [role, uid] of ROLES) {
  const c1 = await b.newContext(); const p1 = await c1.newPage();
  await p1.goto(PROTO);
  await p1.evaluate(([r]) => window.selectRole(r), [role]); await p1.selectOption('#login-uid', uid).catch(() => {}); await p1.evaluate(() => window.doLogin());
  const P = await p1.evaluate(grab);
  const c2 = await b.newContext(); const p2 = await c2.newPage();
  await p2.goto('http://localhost:4173/');
  await p2.fill('#login-username', uid); await p2.fill('#login-password', 'Demo@12345'); await p2.click('#btn-login');
  await p2.waitForFunction(() => document.getElementById('sync-chip')?.textContent === 'Đã đồng bộ', null, { timeout: 30000 });
  const A = await p2.evaluate(grab);
  const out = [];
  for (const k of Object.keys(P)) {
    if (Array.isArray(P[k])) {
      const op = P[k].filter((x) => !A[k].includes(x)), oa = A[k].filter((x) => !P[k].includes(x));
      if (op.length || oa.length) out.push(`${k}: chỉ proto ${JSON.stringify(op)} | chỉ app ${JSON.stringify(oa)}`);
    } else if (P[k] !== A[k]) out.push(`${k}: ${P[k]} vs ${A[k]}`);
  }
  console.log(`${role}/${uid}: ins=${P.ins.length} ncr=${P.ncr.length} po=${P.po.length} → ${out.length ? '\n   ' + out.join('\n   ') : 'KHỚP'}`);
  await c1.close(); await c2.close();
}
await b.close();
