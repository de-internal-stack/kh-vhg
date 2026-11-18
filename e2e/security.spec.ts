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
