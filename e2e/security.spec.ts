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

test('P3: admin enables 2FA in Settings, then logging in needs the authenticator code', async ({ browser }) => {
  const { createHmac } = await import('node:crypto');
  const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const decode = (s: string) => {
    let bits = 0, value = 0; const out: number[] = [];
    for (const c of s.replace(/\s/g, '')) { value = (value << 5) | B32.indexOf(c); bits += 5; if (bits >= 8) { out.push((value >>> (bits - 8)) & 255); bits -= 8; } }
    return Buffer.from(out);
  };
  const totp = (secret: string, offset = 0) => {
    const step = Math.floor(Date.now() / 30000) + offset;
    const msg = Buffer.alloc(8); msg.writeBigUInt64BE(BigInt(step));
    const h = createHmac('sha1', decode(secret)).update(msg).digest();
    const o = h[h.length - 1] & 15;
    return String((((h[o] & 127) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3]) % 1e6).padStart(6, '0');
  };

  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await login(page, 'admin1');
  await waitSynced(page);
  await page.evaluate("navigate('settings')");
  await page.locator('#mfa-on').click();
  const secret = (await page.locator('.mfa-secret code').innerText()).trim();
  await page.fill('#mfa-en-code', totp(secret));
  await page.locator('#mfa-en button.btn-primary').click();
  await expect(page.locator('.mfa-codes code')).toHaveCount(10);
  await page.locator('#mfa-done').click();
  await ctx.close();

  // fresh device: password, then the code prompt
  const ctx2 = await browser.newContext();
  const p2 = await ctx2.newPage();
  await p2.goto('/');
  await p2.fill('#login-username', 'admin1');
  await p2.fill('#login-password', process.env.DEMO_PASSWORD ?? 'Demo@12345');
  await p2.click('#btn-login');
  await expect(p2.locator('#mfa-code')).toBeVisible();
  await p2.fill('#mfa-code', totp(secret, 1)); // the enrolment code is spent; next step's code
  await p2.locator('#mfa-f button.btn-primary').click();
  await expect(p2.locator('#app')).toBeVisible();
  await ctx2.close();
});
