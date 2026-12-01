import { test, expect, type Browser } from '@playwright/test';
import { login, waitSynced, ensureSwControl, apiAs, serverRecord } from './helpers';

async function device(browser: Browser, user: string, viewport = { width: 1280, height: 860 }) {
  const context = await browser.newContext({ viewport });
  const page = await context.newPage();
  await login(page, user);
  await waitSynced(page);
  return { context, page };
}
const syncNow = (page: import('@playwright/test').Page) => page.evaluate(() => (window as any).__vhg.ctx().sync.sync({ manual: true }));

test('workflow: Lead assigns → QC fills & submits → Lead approves (real UI + server)', async ({ browser }) => {
  const L = await device(browser, 'lead1');
  // Lead creates + assigns via the real modal
  await L.page.evaluate(() => (window as any).openCreateInsp('PO-48162'));
  await L.page.click('.type-sel[data-type="FIN"]');
  await L.page.selectOption('#ci-qc', 'qc2');
  await L.page.click('button:has-text("Tạo phiếu →")');
  await expect(L.page.locator('.toast', { hasText: 'Đã giao việc' })).toBeVisible();
  const id = await L.page.evaluate(() => (window as any).__vhg.getDB().inspections.filter((i: any) => i.poId === 'PO-48162').at(-1).id);
  expect(id).toMatch(/^INS-\d{6}-[0-9A-Z]{8}$/);
  await syncNow(L.page);
  await waitSynced(L.page);

  // QC receives it, starts, submits
  const Q = await device(browser, 'qc2');
  expect(await Q.page.evaluate((i) => !!(window as any).gi(i), id)).toBe(true);
  await Q.page.evaluate((i) => {
    const w = window as any;
    w.startInspection(i);
    const ins = w.gi(i);
    (ins.checklistItems || []).forEach((it: any) => (it.result = 'pass'));
    w.saveDB();
    w.doSubmitInsp(i);
  }, id);
  await syncNow(Q.page);
  await waitSynced(Q.page);

  // Lead sees it submitted, approves
  await syncNow(L.page);
  await expect.poll(() => L.page.evaluate((i) => (window as any).gi(i).status, id)).toBe('submitted');
  await L.page.evaluate((i) => (window as any).quickApprove(i), id);
  await syncNow(L.page);
  await waitSynced(L.page);
  const lead = await apiAs('lead1');
  const rec = await serverRecord(lead, 'inspections', id);
  expect(rec).toMatchObject({ status: 'approved', assignedTo: 'qc2', createdBy: 'lead1' });
  // QC sees the approval after sync
  await syncNow(Q.page);
  await expect.poll(() => Q.page.evaluate((i) => (window as any).gi(i).status, id)).toBe('approved');
  await L.context.close();
  await Q.context.close();
});

test('conflict: two devices edit the same NCR field — no silent overwrite, user resolves', async ({ browser }) => {
  const A = await device(browser, 'lead1');
  const B = await device(browser, 'rv1'); // second Lead
  const NCR = 'NCR-0311-01';
  await B.context.setOffline(true);
  await A.page.evaluate((n) => { const w = window as any; w.__vhg.getDB().ncrs.find((x: any) => x.id === n).desc = 'Sửa từ máy A'; return w.saveDB(); }, NCR);
  await syncNow(A.page);
  await waitSynced(A.page);
  await B.page.evaluate((n) => { const w = window as any; w.__vhg.getDB().ncrs.find((x: any) => x.id === n).desc = 'Sửa từ máy B (offline)'; return w.saveDB(); }, NCR);
  await B.context.setOffline(false);
  await syncNow(B.page);
  await expect(B.page.locator('#sync-chip')).toContainText('lỗi đồng bộ');
  // server still has A's version
  const lead = await apiAs('lead1');
  expect((await serverRecord(lead, 'ncrs', NCR))!.desc).toBe('Sửa từ máy A');
  // B opens the sync sheet, sees the diff and keeps its own version (explicit, audited)
  await B.page.click('#sync-chip');
  await expect(B.page.locator('.ss-conf')).toContainText('Sửa từ máy A');
  await B.page.click('button:has-text("Giữ bản của tôi")');
  await expect.poll(async () => (await serverRecord(lead, 'ncrs', NCR))!.desc, { timeout: 30_000 }).toBe('Sửa từ máy B (offline)');
  await A.context.close();
  await B.context.close();
});

test('draft recovery: typing survives an offline reload (autosave to IndexedDB)', async ({ browser }) => {
  const Q = await device(browser, 'qc1');
  await ensureSwControl(Q.page);
  await waitSynced(Q.page);
  await Q.context.setOffline(true);
  await Q.page.evaluate(() => (window as any).navigate('ncr'));
  // NCR created offline by QC with a typed description
  await Q.page.evaluate(() => {
    const w = window as any;
    w.__vhg.getDB().ncrs.push({ id: w.__vhg.newId('NCR'), inspId: 'INS-006', poId: 'PO-48150', severity: 'minor', status: 'open', desc: '', createdBy: 'qc1', createdAt: new Date().toISOString(), photos: [], followers: [] });
    w.saveDB();
  });
  const id = await Q.page.evaluate(() => (window as any).__vhg.getDB().ncrs.at(-1).id);
  // simulate a form field bound to the record + typing (input event → autosave)
  await Q.page.evaluate((i) => {
    const inp = document.createElement('textarea');
    inp.id = 't-desc';
    document.body.appendChild(inp);
    inp.addEventListener('input', () => ((window as any).__vhg.getDB().ncrs.find((x: any) => x.id === i).desc = inp.value));
  }, id);
  await Q.page.fill('#t-desc', 'Mô tả đang gõ dở khi mất mạng');
  await Q.page.waitForTimeout(1500); // autosave debounce
  await Q.page.reload();
  await expect(Q.page.locator('#app')).toBeVisible();
  expect(await Q.page.evaluate((i) => (window as any).__vhg.getDB().ncrs.find((x: any) => x.id === i)?.desc, id)).toBe('Mô tả đang gõ dở khi mất mạng');
  // logout guard warns about unsynced data and keeps it
  await Q.page.evaluate(() => (window as any).vhgLogout());
  await expect(Q.page.locator('.modal-title')).toHaveText('Còn dữ liệu chưa đồng bộ');
  await Q.page.click('button:has-text("Huỷ")');
  await Q.context.setOffline(false);
  await syncNow(Q.page);
  await waitSynced(Q.page);
  const lead = await apiAs('lead1');
  expect((await serverRecord(lead, 'ncrs', id))!.desc).toBe('Mô tả đang gõ dở khi mất mạng');
  await Q.context.close();
});

for (const width of [320, 375, 390, 430, 768]) {
  test(`responsive @mobile: no horizontal overflow at ${width}px`, async ({ browser }) => {
    const Q = await device(browser, 'qc1', { width, height: 800 });
    for (const page of ['dashboard', 'inspections', 'ncr', 'pos']) {
      await Q.page.evaluate((p) => (window as any).navigate(p), page);
      await Q.page.waitForTimeout(150);
      const overflow = await Q.page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, `page ${page}`).toBeLessThanOrEqual(1);
    }
    await expect(Q.page.locator('#sync-chip')).toBeVisible();
    await Q.page.click('#sync-chip');
    await expect(Q.page.locator('.vhg-sheet')).toBeVisible();
    await Q.context.close();
  });
}
