import { expect, type Page, request as pwRequest, type APIRequestContext } from '@playwright/test';
import sharp from 'sharp';

export const PW = process.env.DEMO_PASSWORD ?? 'Demo@12345';
export const API = 'http://localhost:3000';

export async function login(page: Page, user: string) {
  await page.goto('/');
  await page.fill('#login-username', user);
  await page.fill('#login-password', PW);
  await page.click('#btn-login');
  await expect(page.locator('#app')).toBeVisible();
}

export async function waitSynced(page: Page, timeout = 60_000) {
  await expect(page.locator('#sync-chip')).toHaveText('Đã đồng bộ', { timeout });
}

/** Wait until the service worker controls the page (needed for offline reload). */
export async function ensureSwControl(page: Page) {
  await page.evaluate(() => navigator.serviceWorker.ready);
  if (!(await page.evaluate(() => !!navigator.serviceWorker.controller))) {
    await page.reload();
    await expect(page.locator('#app')).toBeVisible();
  }
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
}

/** Distinct test photos (JPEG, some large / rotated with EXIF orientation). */
export async function makePhotos(n: number) {
  const out: { name: string; mimeType: string; buffer: Buffer }[] = [];
  for (let i = 0; i < n; i++) {
    const w = i % 3 === 0 ? 4000 : 1600, h = i % 3 === 0 ? 3000 : 1200;
    let img = sharp({ create: { width: w, height: h, channels: 3, background: { r: (i * 37) % 255, g: (i * 91) % 255, b: (i * 53) % 255 } } })
      .composite([{ input: Buffer.from(`<svg width="${w}" height="${h}"><text x="40" y="200" font-size="160" fill="white">QC ${i + 1}</text></svg>`) }]);
    let buf = await img.jpeg({ quality: 92 }).toBuffer();
    if (i % 4 === 1) buf = await sharp(buf).withMetadata({ orientation: 6 }).jpeg().toBuffer(); // rotated phone photo
    out.push({ name: `photo-${i + 1}.jpg`, mimeType: 'image/jpeg', buffer: buf });
  }
  return out;
}

export async function apiAs(user: string): Promise<APIRequestContext> {
  const ctx = await pwRequest.newContext({ baseURL: API, extraHTTPHeaders: { 'X-Requested-With': 'vhg-qc' } });
  const r = await ctx.post('/api/v1/auth/login', { data: { username: user, password: PW } });
  expect(r.ok()).toBeTruthy();
  return ctx;
}

export async function serverRecord(api: APIRequestContext, collection: string, id: string) {
  let cursor = '0';
  let found: Record<string, unknown> | null = null;
  for (;;) {
    const r = await (await api.get(`/api/v1/sync/pull?cursor=${cursor}&limit=1000`)).json();
    for (const c of r.changes) if (c.collection === collection && c.id === id) found = c.deleted ? null : c.data;
    cursor = r.cursor;
    if (!r.hasMore) break;
  }
  return found;
}
