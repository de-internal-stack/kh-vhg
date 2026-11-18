/**
 * Browser-level security regressions (docs/security/02_VULNERABILITY_REGISTER.md).
 */
import { test, expect } from '@playwright/test';
import { login, waitSynced } from './helpers';

test('VULN-08: logout removes cached server photos and wipes local data by default', async ({ page }) => {
  await login(page, 'lead1');
  await waitSynced(page);
  // Simulate a photo the service worker cached while lead1 was signed in.
  await page.evaluate(async () => {
    const c = await caches.open('vhgqc-files-v1');
    await c.put('/files/00000000-0000-4000-8000-000000000001/full', new Response('img', { headers: { 'Content-Type': 'image/jpeg' } }));
  });
  await page.locator('button:has-text("Đăng xuất"), [onclick*="ogout"]').first().click();
  await expect(page.locator('#lo-wipe')).toBeChecked();
  await page.locator('#lo-ok').click();
  await expect(page.locator('#login-screen')).toBeVisible();
  const state = await page.evaluate(async () => ({
    fileCache: await caches.has('vhgqc-files-v1'),
    dbs: (await indexedDB.databases()).map((d) => d.name),
  }));
  expect(state.fileCache).toBe(false);
  expect(state.dbs).not.toContain('vhgqc-u-lead1');
});

test('VULN-02: a javascript: photo URL in synced data never reaches the DOM', async ({ page }) => {
  await login(page, 'lead1');
  await waitSynced(page);
  const out = await page.evaluate(() => {
    const vhg = (window as any).__vhg;
    return [vhg.thumbUrl('javascript:alert(1)'), vhg.thumbUrl(`/files/x')+alert(1)+('/full`), vhg.thumbUrl('/files/00000000-0000-4000-8000-000000000001/full')];
  });
  expect(out[0]).not.toContain('javascript');
  expect(out[1]).not.toContain("'");
  expect(out[2]).toBe('/files/00000000-0000-4000-8000-000000000001/thumb');
});

test('VULN-07: CSP without script unsafe-inline; screens work through the handler interpreter', async ({ browser }) => {
  const interpreterErrors: string[] = [];
  for (const user of ['lead1', 'qc1', 'mer1']) {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    page.on('console', (m) => { if (m.type() === 'error' && m.text().includes('[inline-handlers]')) interpreterErrors.push(`${user}: ${m.text()}`); });
    const res = await page.goto('/');
    const csp = res!.headers()['content-security-policy'] ?? '';
    expect(csp).toContain("script-src 'self'");
    expect(csp).not.toMatch(/script-src[^;]*unsafe-inline/);
    await login(page, user); // the login button itself uses an inline handler
    await waitSynced(page);
    expect(await page.evaluate('window.__vhgInlineProbe === undefined')).toBe(true);
    const pages = (await page.evaluate('NAV[ME.role].map((n) => n.id)')) as string[];
    expect(pages.length).toBeGreaterThan(0);
    let clicked = 0;
    for (const id of pages) {
      const link = page.locator(`[onclick="navigate('${id}')"]`).first();
      if (await link.isVisible().catch(() => false)) {
        await link.click();
        await expect.poll(() => page.evaluate('CURRENT_PAGE')).toBe(id);
        clicked++;
      }
    }
    expect(clicked, `${user}: sidebar links clicked`).toBeGreaterThan(0);
    await page.evaluate("navigate('dashboard')");
    const row = page.locator('#page-content [onclick]').first();
    if (await row.isVisible().catch(() => false)) await row.click();
    await ctx.close();
  }
  expect(interpreterErrors).toEqual([]);
});
