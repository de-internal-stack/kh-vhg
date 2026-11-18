/**
 * Mandatory test case (spec §20.3): offline inspection with 10 photos, restart offline,
 * edit, reconnect, upload interrupted mid-way, retry, verify PostgreSQL metadata +
 * stored files + linkage, no duplicates.
 */
import { test, expect } from '@playwright/test';
import { login, waitSynced, ensureSwControl, makePhotos, apiAs, serverRecord } from './helpers';

const INSP = 'INS-DIR-96-TODAY'; // demo: pending DIR inspection assigned to qc1

test('offline: 10 photos survive restart, sync with interrupted upload, no duplicates', async ({ page, context }) => {
  // 1. login + initialise online
  await login(page, 'qc1');
  await waitSynced(page);
  await ensureSwControl(page);
  await waitSynced(page);

  // 2. go fully offline
  await context.setOffline(true);

  // 3–5. open the inspection and add 10 photos through the real picker (desktop drop zone → file chooser)
  await page.evaluate((id) => (window as any).startInspection(id), INSP);
  await page.evaluate((id) => (window as any).addInspPhotos(id), INSP);
  await expect(page.locator('#dz')).toBeVisible();
  const chooser = page.waitForEvent('filechooser');
  await page.click('#dz-pick');
  await (await chooser).setFiles(await makePhotos(10));

  // 6–7. preview + saved (record references 10 photos; blobs in IndexedDB)
  await expect.poll(() => page.evaluate((id) => (window as any).gi(id).photos.length, INSP), { timeout: 60_000 }).toBe(10);
  await page.evaluate(() => (window as any).saveDB());
  const local = await page.evaluate(async () => {
    const ctx = (window as any).__vhg.ctx();
    return { atts: await ctx.local.attachments.count(), outbox: await ctx.local.outbox.count() };
  });
  expect(local.atts).toBeGreaterThanOrEqual(10);
  expect(local.outbox).toBeGreaterThan(0);
  await expect(page.locator('#sync-chip')).toContainText('Offline');

  // 8–11. "close and reopen" while still offline: full reload served by the service worker
  await page.reload();
  await expect(page.locator('#app')).toBeVisible();
  const urls: string[] = await page.evaluate((id) => (window as any).gi(id).photos.map((p: any) => p.url), INSP);
  expect(urls).toHaveLength(10);
  expect(new Set(urls).size).toBe(10);
  // thumbnails render from the device (service worker → IndexedDB), not broken
  const loaded = await page.evaluate(async (us: string[]) => {
    const ok = await Promise.all(us.map((u) => new Promise<boolean>((res) => {
      const i = new Image();
      i.onload = () => res(i.naturalWidth > 0 && i.naturalWidth <= 360);
      i.onerror = () => res(false);
      i.src = u.replace(/\/full$/, '/thumb');
    })));
    return ok.filter(Boolean).length;
  }, urls);
  expect(loaded).toBe(10);
  // rotated EXIF photo (#2) must be portrait after processing
  const dims = await page.evaluate(async (id) => {
    const a = await (window as any).__vhg.ctx().local.attachments.get(id);
    return { w: a.width, h: a.height, size: a.size };
  }, urls[1].split('/')[2]);
  expect(dims.h).toBeGreaterThan(dims.w);
  expect(Math.max(dims.w, dims.h)).toBeLessThanOrEqual(1920);

  // 12. edit offline: caption on photo 1, remove photo 10
  await page.evaluate(async (id) => {
    const ins = (window as any).gi(id);
    ins.photos[0].caption = 'Vết nứt góc trái';
    ins.photos.splice(9, 1);
    await (window as any).saveDB();
  }, INSP);
  const kept = urls.slice(0, 9);

  // 13–18. back online, but the first 3 upload attempts fail; one more is processed by the
  // server but the response is lost (client must retry without creating a duplicate).
  let failures = 3, lostResponses = 1;
  await page.route('**/api/v1/attachments/**', async (route) => {
    if (route.request().method() !== 'PUT') return route.continue();
    if (failures > 0) { failures--; return route.abort('connectionreset'); }
    if (lostResponses > 0) { lostResponses--; await route.fetch(); return route.abort('connectionreset'); }
    return route.continue();
  });
  await context.setOffline(false);
  await page.evaluate(() => (window as any).__vhg.ctx().sync.sync({ manual: true }));
  await expect.poll(async () => page.evaluate(async () => {
    const ctx = (window as any).__vhg.ctx();
    await ctx.sync.sync({ manual: true });
    return ctx.sync.state.pendingPhotos + ctx.sync.state.pendingRecords;
  }), { timeout: 90_000, intervals: [2000] }).toBe(0);
  await waitSynced(page);
  expect(failures).toBe(0);
  expect(lostResponses).toBe(0);

  // 19–21. verify on the server: record, metadata, files, linkage, no duplicates
  const lead = await apiAs('lead1');
  const rec = await serverRecord(lead, 'inspections', INSP);
  expect(rec).not.toBeNull();
  const serverUrls = (rec!.photos as any[]).map((p) => p.url);
  expect(serverUrls).toEqual(kept);
  expect((rec!.photos as any[])[0].caption).toBe('Vết nứt góc trái');
  for (const u of kept) {
    const id = u.split('/')[2];
    const meta = await (await lead.get(`/api/v1/attachments/${id}`)).json();
    expect(meta.attachment.status).toBe('uploaded');
    expect(meta.attachment.entityId).toBe(INSP);
    const full = await lead.get(`/files/${id}/full`);
    expect(full.status()).toBe(200);
    expect(full.headers()['content-type']).toMatch(/^image\//);
    expect((await full.body()).length).toBe(meta.attachment.sizeBytes);
  }
  // the removed 10th photo is not part of the record (never uploaded or marked unreferenced)
  expect(serverUrls).not.toContain(urls[9]);
  // QC of another team cannot read these files by guessing the id
  const other = await apiAs('qc3');
  expect((await other.get(`/files/${kept[0].split('/')[2]}/full`)).status()).toBe(404);
});
