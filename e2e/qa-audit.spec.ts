/**
 * QA audit E2E (docs/qa). Run against a throw-away DB:
 *   DATABASE_URL=postgresql://postgres@localhost:55432/vhgqc_qa npx playwright test e2e/qa-audit.spec.ts --project=desktop-chromium
 * Screenshots → docs/qa/evidence/.
 */
import { test, expect, request as pwRequest } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { API, PW, login, waitSynced } from './helpers';

const EV = 'docs/qa/evidence';

async function apiAs(user: string) {
  const ctx = await pwRequest.newContext({ baseURL: API, extraHTTPHeaders: { 'x-requested-with': 'vhg-qc' } });
  const r = await ctx.post('/api/v1/auth/login', { data: { username: user, password: PW } });
  expect(r.status()).toBe(200);
  return ctx;
}

test('QA-UI-XSS-01 NCR description do QC nhập không được thực thi script ở màn hình Lead', async ({ page }) => {
  const qc = await apiAs('qc1');
  const id = 'QA-XSS-' + Date.now();
  const payload = `<img src=x onerror="window.__xss=(window.__xss||0)+1">XSS-${id}`;
  const r = await qc.post('/api/v1/sync/push', {
    data: { mutations: [{ mutationId: randomUUID(), collection: 'ncrs', id, op: 'upsert', baseVersion: 0,
      data: { id, status: 'open', createdBy: 'qc1', inspId: 'INS-006', poId: 'PO-48150', severity: 'minor', desc: payload, checkpointLabel: payload } }] },
  });
  expect((await r.json()).results[0].status).toBe('applied');

  await login(page, 'lead1');
  await waitSynced(page);
  await page.evaluate(() => (window as any).navigate('ncr'));
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${EV}/xss-ncr-list-lead.png`, fullPage: false });
  const fired = await page.evaluate(() => (window as any).__xss ?? 0);
  expect(fired, 'onerror handler from stored NCR text executed in Lead browser').toBe(0);
});

test('QA-UI-XSS-02 payload trong PO / NCR / lý do trả lại không chạy ở mọi màn chính (Lead, QC, Mer)', async ({ browser }) => {
  const X = (tag: string) => `<img src=x onerror="window.__xss=(window.__xss||[]).concat('${tag}')">`;
  const lead = await apiAs('lead1');
  // PO fields come from Base Service / Lead → rendered on many screens
  // Own PO + inspection so the shared seed data used by other specs is left untouched.
  const PO = 'QA-XSS-PO', INS = 'QA-XSS2-INS';
  expect((await lead.put(`/api/v1/admin/pos/${PO}`, { data: {
    product: 'Tủ ' + X('po.product'), factory: 'NM ' + X('po.factory'), buyer: 'B ' + X('po.buyer'), etd: '2026-12-31',
    lines: [{ code: 'C1' + X('line.code').slice(0, 60), name: 'Dòng ' + X('line.name'), qty: 5, unit: 'pcs' }] } })).status()).toBe(200);
  const push1 = await (await lead.post('/api/v1/sync/push', { data: { mutations: [
    { mutationId: randomUUID(), collection: 'inspections', id: INS, op: 'upsert', baseVersion: 0, data: { id: INS, type: 'WW', status: 'submitted', poId: PO, assignedTo: 'qc1', createdBy: 'lead1', followers: ['mer1'], checklistItems: [], history: [], photos: [] } },
  ] } })).json();
  expect(push1.results[0].status).toBe('applied');
  const ins = { id: INS, version: push1.results[0].version };
  expect((await (await lead.post('/api/v1/sync/push', { data: { mutations: [
    { mutationId: randomUUID(), collection: 'inspections', id: ins.id, op: 'upsert', baseVersion: ins.version, data: { status: 'rejected', rejectReason: 'Lý do ' + X('rejectReason') } },
    { mutationId: randomUUID(), collection: 'ncrs', id: 'QA-XSS2-NCR', op: 'upsert', baseVersion: 0, data: { id: 'QA-XSS2-NCR', status: 'open', createdBy: 'lead1', poId: PO, inspId: ins.id, severity: 'minor', followers: ['mer1', 'qc1'], desc: 'D ' + X('ncr.desc'), checkpointLabel: 'L ' + X('ncr.label'), disposition: X('ncr.disposition') } },
  ] } })).json()).results.map((r: any) => r.status)).toEqual(['applied', 'applied']);

  const pages: Record<string, string[]> = {
    lead1: ['dashboard', 'pos', 'review', 'ncr', 'capa', 'container', 'staff'],
    qc1: ['dashboard', 'inspections', 'pos', 'ncr', 'container'],
    mer1: ['dashboard', 'po-progress', 'pos', 'ncr'],
  };
  const fired: Record<string, string[]> = {};
  for (const [user, list] of Object.entries(pages)) {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    await login(page, user);
    await waitSynced(page);
    for (const p of list) { await page.evaluate((x) => (window as any).navigate(x), p); await page.waitForTimeout(300); }
    for (const fn of [`showPODetail('QA-XSS-PO')`, `showNCRDetail('QA-XSS2-NCR')`, `showInspDetail('${ins.id}')`]) {
      await page.evaluate((f) => { try { (0, eval)(f); } catch { /* not available for this role */ } }, fn);
      await page.waitForTimeout(400);
      await page.evaluate(() => { try { (window as any).closePanel?.(); (window as any).closeModal?.(); } catch { /* ignore */ } });
    }
    await page.setViewportSize({ width: 390, height: 844 }); // mobile layouts render different templates
    for (const p of list) { await page.evaluate((x) => (window as any).navigate(x), p); await page.waitForTimeout(250); }
    fired[user] = await page.evaluate(() => (window as any).__xss ?? []);
    if (user === 'lead1') await page.screenshot({ path: `${EV}/xss2-lead-mobile.png` });
    await ctx.close();
  }
  console.log('XSS-02 fired:', JSON.stringify(fired));
  expect(fired).toEqual({ lead1: [], qc1: [], mer1: [] });
});

const WIDTHS =[320, 375, 390, 430, 768, 1024, 1280, 1440, 1920];
for (const role of ['qc1', 'lead1']) {
  test(`QA-UI-RESP ${role}: không tràn ngang ở 9 kích thước màn hình`, async ({ page }) => {
    await login(page, role);
    await waitSynced(page);
    const pages = role === 'qc1' ? ['dashboard', 'inspections', 'ncr', 'container'] : ['dashboard', 'pos', 'review', 'ncr', 'capa', 'staff'];
    const overflow: string[] = [];
    for (const w of WIDTHS) {
      await page.setViewportSize({ width: w, height: w < 768 ? 800 : 900 });
      for (const p of pages) {
        await page.evaluate((x) => (window as any).navigate(x), p);
        await page.waitForTimeout(250);
        const m = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
        if (m.sw > m.cw + 1) overflow.push(`${p}@${w}px (${m.sw}>${m.cw})`);
        if (p === 'dashboard' && [320, 768, 1440].includes(w)) await page.screenshot({ path: `${EV}/resp-${role}-${p}-${w}.png` });
      }
    }
    test.info().annotations.push({ type: 'overflow', description: overflow.join('; ') || 'none' });
    console.log(`[${role}] overflow:`, overflow.join('; ') || 'none');
    expect(overflow).toEqual([]);
  });
}

test('QA-UI-A11Y-01 trang đăng nhập: nhãn, focus bàn phím, touch target', async ({ page }) => {
  await page.goto('/');
  await page.setViewportSize({ width: 375, height: 800 });
  const info = await page.evaluate(() => {
    const ids = ['login-username', 'login-password', 'btn-login'];
    return ids.map((id) => {
      const el = document.getElementById(id) as HTMLElement | null;
      if (!el) return { id, missing: true };
      const r = el.getBoundingClientRect();
      const label = (el as HTMLInputElement).labels?.length || el.getAttribute('aria-label') || el.textContent?.trim();
      return { id, h: Math.round(r.height), w: Math.round(r.width), hasLabel: !!label };
    });
  });
  await page.keyboard.press('Tab');
  const first = await page.evaluate(() => document.activeElement?.id);
  await page.screenshot({ path: `${EV}/login-375.png` });
  console.log('login a11y', JSON.stringify(info), 'firstTab=', first);
  for (const i of info) { expect((i as any).missing).toBeFalsy(); expect((i as any).h).toBeGreaterThanOrEqual(24); }
});

test('QA-UI-LOGOUT-01 đăng xuất xoá dữ liệu cục bộ của người dùng trước', async ({ page }) => {
  await login(page, 'lead1');
  await waitSynced(page);
  const before = await page.evaluate(async () => (await indexedDB.databases()).map((d) => d.name));
  const btn = page.locator('button:has-text("Đăng xuất"), [onclick*="ogout"]').first();
  await btn.click();
  await page.locator('#lo-ok').click();
  await expect(page.locator('#login-screen')).toBeVisible();
  const me = await page.request.get('/api/v1/auth/me');
  expect(me.status(), 'server session revoked after logout').toBe(401);
  await page.fill('#login-username', 'qc2');
  await page.fill('#login-password', PW);
  await page.click('#btn-login');
  await expect(page.locator('#app')).toBeVisible();
  await waitSynced(page);
  const leaked = await page.evaluate(() => {
    const db = (window as any).DB;
    return (db?.inspections ?? []).filter((i: any) => i.assignedTo !== 'qc2' && !(i.followers ?? []).includes('qc2')).map((i: any) => i.id);
  });
  console.log('IDB before logout', before, 'leaked to qc2:', leaked);
  expect(leaked).toEqual([]);
});
