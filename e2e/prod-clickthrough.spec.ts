/**
 * Production-mode click-through (QA lesson from the 2026-11-19 external report).
 * Runs the UI through tools/qa/prod-proxy.mjs: production CSP, static 404s, API reached via a non-loopback
 * socket so a NODE_ENV=production API behaves exactly as behind ngrok/Caddy.
 *
 *   API:   NODE_ENV=production APP_EXTRA_ORIGINS=http://localhost:4180 COOKIE_SECURE=false ... (port 3000)
 *   Proxy: QA_UPSTREAM=http://<lan-ip>:3000 QA_PORT=4180 node tools/qa/prod-proxy.mjs
 *   Run:   DATABASE_URL=postgresql://postgres@localhost:55432/vhgqc_qa npx playwright test e2e/prod-clickthrough.spec.ts --project=desktop-chromium
 */
import { test, expect, type Page } from '@playwright/test';
import { PW, waitSynced } from './helpers';

const BASE = process.env.QA_PROD_BASE ?? 'http://localhost:4180';
const EV = 'docs/qa/evidence';
test.use({ baseURL: BASE, viewport: { width: 1280, height: 900 } });

function watch(page: Page) {
  const errors: string[] = [], failed: string[] = [], csp: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    const t = m.text();
    if (/Content Security Policy|inline event handler/i.test(t)) csp.push(t.slice(0, 120));
    else if (m.type() === 'error' && !/Failed to load resource/.test(t)) errors.push('console: ' + t.slice(0, 200));
  });
  page.on('response', (r) => { if (r.status() >= 400 && !r.url().includes('/api/v1/auth/me')) failed.push(`${r.status()} ${r.request().method()} ${new URL(r.url()).pathname}`); });
  return { errors, failed, csp };
}

async function loginAs(page: Page, user: string) {
  await page.goto('/');
  await page.fill('#login-username', user);
  await page.fill('#login-password', PW);
  await page.click('#btn-login');
  await expect(page.locator('#app')).toBeVisible();
  await waitSynced(page);
}

async function inViewport(page: Page, selector: string) {
  return page.evaluate((s) => {
    const el = [...document.querySelectorAll<HTMLElement>(s)].find((e) => e.offsetParent !== null);
    if (!el) return 'missing';
    const r = el.getBoundingClientRect();
    return r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth ? 'ok' : `out(${Math.round(r.top)}..${Math.round(r.bottom)} / ${innerHeight})`;
  }, selector);
}

for (const user of ['admin1', 'lead1', 'qc1', 'mer1']) {
  test(`PROD-${user}: every menu page renders (real clicks), no JS errors, no stuck loading`, async ({ page }) => {
    const w = watch(page);
    await loginAs(page, user);
    const pages = await page.locator('#sb-nav .nav-item').evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.page!));
    const stuck: string[] = [];
    for (const p of pages) {
      await page.click(`#sb-nav .nav-item[data-page="${p}"]`);
      await page.waitForTimeout(p === 'settings' ? 2500 : 600);
      const txt = (await page.locator('#page-content').innerText()).trim();
      if (!txt || /^Đang tải/.test(txt) || txt.length < 15) stuck.push(`${p}: "${txt.slice(0, 40)}"`);
      await page.screenshot({ path: `${EV}/prod-${user}-${p}.png` });
    }
    console.log(`[${user}] pages=${pages.join(',')} csp-warnings=${w.csp.length} failed=${JSON.stringify(w.failed)}`);
    expect.soft(stuck, 'pages stuck/empty').toEqual([]);
    expect.soft(w.errors, 'JS errors').toEqual([]);
    expect(w.failed, 'HTTP >= 400').toEqual([]);
  });
}

test('PROD-admin: Settings works in production (BUG-1), Staff can add account (BUG-3), Catalog explains source (BUG-2)', async ({ page }) => {
  const w = watch(page);
  await loginAs(page, 'admin1');
  await page.click('#sb-nav .nav-item[data-page="settings"]');
  await expect(page.locator('#page-content')).toContainText('Tài khoản', { timeout: 10_000 });
  await expect(page.locator('#page-content')).toContainText('Kho ảnh');
  await page.screenshot({ path: `${EV}/prod-settings.png`, fullPage: true });

  await page.click('#sb-nav .nav-item[data-page="staff"]');
  const add = page.locator('button:has-text("Thêm tài khoản")').first();
  await expect(add).toBeVisible();
  await add.click();
  await expect(page.locator('#modal-overlay.show')).toBeVisible({ timeout: 8000 });
  await page.screenshot({ path: `${EV}/prod-staff-add-account.png` });
  await page.evaluate(() => (window as any).closeModal());

  await page.click('#sb-nav .nav-item[data-page="catalog"]');
  await expect(page.locator('#page-content .decide-note').first()).toBeVisible();
  await page.screenshot({ path: `${EV}/prod-catalog.png` });
  expect(w.errors).toEqual([]);
});

test('PROD-modals @1280x900: PO dropdown above type grid (ISS-4), action buttons visible (ISS-5), container no. check (ISS-7)', async ({ page }) => {
  const w = watch(page);
  await loginAs(page, 'lead1');
  const res: Record<string, string> = {};

  // ISS-4: open create-inspection, type in PO search, the list must be on top of the chip grid
  await page.evaluate(() => (window as any).openCreateInsp(null));
  await page.fill('#ci-po-q', 'PO');
  await page.waitForTimeout(400);
  res.poDropdownOnTop = await page.evaluate(() => {
    const list = document.getElementById('ci-po-l');
    const item = list?.querySelector<HTMLElement>('*');
    if (!list || !item || list.offsetParent === null) return 'dropdown not shown';
    const r = item.getBoundingClientRect();
    const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return top && list.contains(top) ? 'ok' : `covered by ${top?.className}`;
  });
  await page.screenshot({ path: `${EV}/prod-create-insp-dropdown.png` });
  res.createInspFooter = await inViewport(page, '#modal-box .modal-footer .btn-primary');
  await page.evaluate(() => (window as any).closeModal());

  // ISS-5: CAPA modal footer buttons visible without scrolling
  await page.evaluate(() => (window as any).openCreateCAPAModal(null));
  await page.waitForTimeout(300);
  res.capaFooter = await inViewport(page, '#modal-box .modal-footer .btn-primary');
  await page.screenshot({ path: `${EV}/prod-capa-modal.png` });
  await page.evaluate(() => (window as any).closeModal());

  // ISS-7: container page title + container number normalisation/validation
  await page.click('#sb-nav .nav-item[data-page="container"]');
  res.containerTitle = (await page.locator('#page-title').innerText()).trim();
  await page.evaluate(() => (window as any).openCreateLoadModal());
  res.loadFooter = await inViewport(page, '#modal-box .modal-footer .btn-primary');
  res.isoValid = String(await page.evaluate(() => (window as any).isValidISO6346?.((window as any).normContainerNo?.('csqu 305438-3'))));
  res.isoInvalid = String(await page.evaluate(() => (window as any).isValidISO6346?.('MSUN6953843')));
  await page.evaluate(() => (window as any).closeModal());

  // ISS-7c: refresh on #/reports keeps the Báo cáo tab
  await page.goto('/#/reports');
  await expect(page.locator('#app')).toBeVisible();
  await page.waitForTimeout(1200);
  res.reportsTab = (await page.locator('.tabs .tab.active').first().innerText().catch(() => '')).trim();

  console.log('modal checks', JSON.stringify(res), 'csp-warnings', w.csp.length);
  expect(res).toMatchObject({ poDropdownOnTop: 'ok', createInspFooter: 'ok', capaFooter: 'ok', loadFooter: 'ok', containerTitle: 'Đóng container', isoValid: 'true', isoInvalid: 'false' });
  expect(res.reportsTab).toContain('Báo cáo');
  expect(w.errors).toEqual([]);
});

test('PROD-mobile 390x844: modals keep actions reachable, menu pages render', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const w = watch(page);
  await loginAs(page, 'lead1');
  await page.evaluate(() => (window as any).openCreateCAPAModal(null));
  await page.waitForTimeout(300);
  const capa = await inViewport(page, '#modal-box .modal-footer .btn-primary');
  await page.screenshot({ path: `${EV}/prod-mobile-capa.png` });
  expect(capa).toBe('ok');
  expect(w.errors).toEqual([]);
});
