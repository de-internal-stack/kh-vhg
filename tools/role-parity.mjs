import { chromium } from '@playwright/test';
import { pathToFileURL } from 'node:url';

const PROTO = pathToFileURL('D:/_app_qc_vhg/vhg-qc.html').href;
const APP = 'http://localhost:4173/';
const ROLES = [['admin', 'admin1'], ['lead', 'lead1'], ['qc', 'qc1'], ['qc', 'qc2'], ['qc', 'qc4'], ['mer', 'mer1']];
const DETAILS = [
  ['insp', 'INS-001'], ['insp', 'INS-002'], ['insp', 'INS-PLY-56191'], ['insp', 'INS-DIR-96-TODAY'], ['insp', 'INS-PIG-DOVE'],
  ['ncr', 'NCR-0311-01'], ['ncr', 'NCR-2611-02'], ['po', 'PO-48150'], ['po', 'PO-56191'], ['capa', 'CAPA-002'],
];
const norm = (s) => s.replace(/\d+/g, '#').replace(/\s+/g, ' ').trim();

async function collect(page) {
  return page.evaluate(() => {
    const vis = (e) => !!(e.offsetWidth || e.offsetHeight || e.getClientRects().length);
    const texts = (root) => root ? [...new Set([...root.querySelectorAll('button, .btn, [onclick], a[href^="#"], select, .tab')]
      .filter(vis).map((e) => (e.tagName === 'SELECT' ? 'select:' + (e.id || e.getAttribute('aria-label') || '') : (e.textContent || e.getAttribute('aria-label') || '').trim()))
      .filter((t) => t && t.length < 60))].sort() : [];
    return {
      title: document.getElementById('page-title')?.textContent ?? '',
      actions: texts(document.getElementById('header-actions')),
      content: texts(document.getElementById('page-content')),
      panel: document.getElementById('side-panel')?.classList.contains('open') ? texts(document.getElementById('sp-body')) : [],
      panelTitle: document.getElementById('sp-title')?.textContent ?? '',
    };
  });
}

async function crawl(browser, kind, role, uid, DETAILS) {
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } });
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  if (kind === 'proto') {
    await p.goto(PROTO);
    await p.evaluate(([r]) => window.selectRole(r), [role]); await p.selectOption('#login-uid', uid).catch(() => {}); await p.evaluate(() => window.doLogin());
  } else {
    await p.goto(APP);
    await p.fill('#login-username', uid);
    await p.fill('#login-password', 'Demo@12345');
    await p.click('#btn-login');
    await p.waitForSelector('#app', { state: 'visible' });
    await p.waitForFunction(() => document.getElementById('sync-chip')?.textContent === 'Đã đồng bộ', null, { timeout: 30000 });
  }
  await p.waitForTimeout(300);
  const out = { nav: await p.$$eval('.nav-item', (n) => n.map((x) => x.dataset.page + ':' + x.querySelector('span:nth-child(2)')?.textContent)), pages: {}, details: {}, errors };
  for (const id of out.nav.map((n) => n.split(':')[0])) {
    await p.evaluate((i) => { window.closeModal?.(); window.navigate(i); }, id);
    await p.waitForTimeout(250);
    out.pages[id] = await collect(p);
  }
  out.vis = await p.evaluate(() => [...window.visInspections().map((i) => ['insp', i.id]), ...window.visNCRs().map((n) => ['ncr', n.id]), ...window.visPOs().map((x) => ['po', x.id])]);
  for (const [k, id] of (DETAILS || out.vis)) {
    await p.evaluate(([k, id]) => {
      window.closeModal?.(); window.closePanel?.();
      try {
        if (k === 'insp') window.showInspDetail(id);
        if (k === 'ncr') window.showNCRDetail(id);
        if (k === 'po') window.showPODetail(id);
        if (k === 'capa') window.showCAPADetail(id);
      } catch (e) { return String(e); }
    }, [k, id]);
    await p.waitForTimeout(250);
    const c = await collect(p);
    out.details[`${k}:${id}`] = { title: c.panelTitle, buttons: c.panel };
  }
  out.canEdit = await p.evaluate(() => {
    const db = window.__vhg ? window.__vhg.getDB() : DB; // eslint-disable-line no-undef
    return db.inspections.filter((i) => window.canEditTask(i)).map((i) => i.id).sort();
  });
  await ctx.close();
  return out;
}

const diff = (a, b) => ({ onlyProto: a.filter((x) => !b.includes(x)), onlyApp: b.filter((x) => !a.includes(x)) });
const browser = await chromium.launch();
let issues = 0;
for (const [role, uid] of ROLES) {
  const P = await crawl(browser, 'proto', role, uid);
  const A = await crawl(browser, 'app', role, uid, P.vis);
  console.log(`\n================ ${role} (${uid}) ================`);
  const show = (label, d) => {
    const a = d.onlyProto.map(norm), b = d.onlyApp.map(norm);
    const da = a.filter((x) => !b.includes(x)), db = b.filter((x) => !a.includes(x));
    if (da.length || db.length) { issues++; console.log(`  ${label}\n     chỉ prototype: ${JSON.stringify(da)}\n     chỉ app:       ${JSON.stringify(db)}`); }
  };
  show('MENU', diff(P.nav, A.nav));
  for (const id of new Set([...Object.keys(P.pages), ...Object.keys(A.pages)])) {
    const p = P.pages[id] ?? { title: '-', actions: [], content: [] }, a = A.pages[id] ?? { title: '-', actions: [], content: [] };
    if (p.title !== a.title) { issues++; console.log(`  [${id}] title: "${p.title}" vs "${a.title}"`); }
    show(`[${id}] header`, diff(p.actions, a.actions));
    show(`[${id}] content`, diff(p.content, a.content));
  }
  for (const k of Object.keys(P.details)) {
    show(`{${k}} panel`, diff(P.details[k].buttons, A.details[k].buttons));
  }
  show('canEditTask', diff(P.canEdit, A.canEdit));
  if (A.errors.length) { issues++; console.log('  APP JS ERRORS:', A.errors.slice(0, 5)); }
  if (P.errors.length) console.log('  (proto js errors:', P.errors.slice(0, 3), ')');
}
console.log(`\nTOTAL DIFF GROUPS: ${issues}`);
await browser.close();
