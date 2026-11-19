/**
 * Role parity: every action the prototype UI offers to a role must be accepted by the
 * server (no "rejected"/conflict left in the outbox), and the result must be on the server.
 * Actions are driven through the real UI functions + modals of the ported prototype.
 */
import { test, expect, type Page } from '@playwright/test';
import { login, waitSynced, apiAs, serverRecord } from './helpers';

const w = (p: Page, fn: string, ...args: unknown[]) => p.evaluate(([f, a]) => (window as any)[f as string](...(a as unknown[])), [fn, args] as const);
const db = (p: Page) => p.evaluate(() => (window as any).__vhg.getDB());

async function syncClean(p: Page) {
  await p.evaluate(() => (window as any).__vhg.ctx().sync.sync({ manual: true }));
  const bad = await p.evaluate(async () => (await (window as any).__vhg.ctx().local.outbox.toArray())
    .filter((e: any) => e.status !== 'pending').map((e: any) => `${e.key}: ${e.status} ${e.lastError ?? ''}`));
  expect(bad, 'server rejected UI actions').toEqual([]);
  await waitSynced(p);
}

test('Lead: create/assign, reassign, reject, approve (exception), NCR status, CAPA create/close, container load, ship exception, follow, notifications', async ({ page }) => {
  await login(page, 'lead1');
  await waitSynced(page);
  // create + assign
  await w(page, 'openCreateInsp', 'PO-48150');
  await page.click('.type-sel[data-type="PIG"]');
  await page.selectOption('#ci-qc', 'qc1');
  await page.click('#modal-box button:has-text("Tạo phiếu →")');
  const newId = (await db(page)).inspections.at(-1).id;
  // reassign a pending task
  await w(page, 'openReassign', 'INS-WW-C2B');
  await page.selectOption('#ra-qc', 'qc3');
  await page.fill('#ra-reason', 'Cân tải');
  await page.click('#modal-box button:has-text("Giao lại →")');
  // reject a submitted form
  await w(page, 'showRejectModal', 'INS-002');
  await page.fill('#reject-reason', 'Thiếu ảnh mặt sau');
  await page.click('#modal-box button:has-text("Trả lại")');
  // approve with open NCR → exception approval
  await w(page, 'quickApprove', 'INS-001');
  await page.click('#modal-box button:has-text("Duyệt ngoại lệ")');
  // NCR status
  await w(page, 'showNCRDetail', 'NCR-0311-01');
  await page.selectOption('#ncr-status-sel', 'in-progress');
  await w(page, 'updateNCRStatus', 'NCR-0311-01');
  // CAPA create + close
  await w(page, 'openCreateCAPAModal', 'NCR-0311-01');
  await page.fill('#capa-w1', 'Sơn chưa đủ thời gian khô');
  await page.fill('#capa-corr', 'Chà sửa, sơn lại toàn lô');
  await page.fill('#capa-prev', 'Kiểm thời gian khô mỗi ca');
  await page.click('#modal-box button:has-text("Tạo CAPA →")');
  const capaId = (await db(page)).capas.at(-1).id;
  await w(page, 'doCloseCAPA', 'CAPA-002');
  // container load for qc1
  await w(page, 'openCreateLoadModal');
  await page.selectOption('#load-po', 'PO-48151');
  await page.fill('#load-container', 'MSUN 1234567');
  await page.selectOption('#load-qc', 'qc1');
  // 'MSUN 1234567' fails the ISO 6346 check digit → non-blocking confirm; the Lead chooses to save anyway.
  let warned = '';
  page.once('dialog', (d) => { warned = d.message(); void d.accept(); });
  await page.click('#modal-box button:has-text("Tạo lệnh →")');
  expect(warned).not.toBe('');
  const loadId = (await db(page)).loads.at(-1).id;
  // ship exception, follow, notifications
  await w(page, 'openShipException', 'PO-56191');
  await page.fill('#se-reason', 'Khách đồng ý nhận, NCR xử lý tại kho');
  await page.click('#modal-box button:has-text("Duyệt ngoại lệ")');
  await w(page, 'toggleFollow', 'insp', 'INS-PLY-56191');
  await page.evaluate(() => (window as any).markAllRead({ stopPropagation() {} }));
  await syncClean(page);

  const api = await apiAs('lead1');
  expect(await serverRecord(api, 'inspections', newId)).toMatchObject({ assignedTo: 'qc1', type: 'PIG', status: 'pending' });
  expect(await serverRecord(api, 'inspections', 'INS-WW-C2B')).toMatchObject({ assignedTo: 'qc3' });
  expect(await serverRecord(api, 'inspections', 'INS-002')).toMatchObject({ status: 'rejected', rejectReason: 'Thiếu ảnh mặt sau' });
  expect(await serverRecord(api, 'inspections', 'INS-001')).toMatchObject({ status: 'approved' });
  expect(await serverRecord(api, 'ncrs', 'NCR-0311-01')).toMatchObject({ status: 'in-progress' });
  expect(await serverRecord(api, 'capas', capaId)).toMatchObject({ ncrId: 'NCR-0311-01', status: 'open' });
  expect(await serverRecord(api, 'capas', 'CAPA-002')).toMatchObject({ status: 'closed' });
  expect(await serverRecord(api, 'loads', loadId)).toMatchObject({ assignedTo: 'qc1', containerNo: 'MSUN1234567' }); // normalised (uppercase, no spaces)
  expect(await serverRecord(api, 'shipExceptions', 'PO-56191')).toMatchObject({ by: 'lead1' });
  expect(((await serverRecord(api, 'inspections', 'INS-PLY-56191'))!.followers as string[])).toContain('lead1');
});

test('QC: start, draft, fail item → NCR, follow, notifications, container checklist, submit', async ({ page }) => {
  await login(page, 'qc1');
  await waitSynced(page);
  const id = 'INS-FIN-48151';
  await w(page, 'startInspection', id);
  await page.evaluate((i) => {
    const ins = (window as any).gi(i);
    ins.checklistItems.forEach((it: any, k: number) => {
      it.result = k === 0 ? 'fail' : 'pass';
      if (k === 0) { it.failDesc = 'Xước mặt cánh'; it.severity = 'minor'; }
    });
    return (window as any).saveDB();
  }, id);
  await w(page, 'saveDraft', id);
  const n0 = (await db(page)).ncrs.length;
  await w(page, 'createNCRFromItem', id, 0);
  const ncr = (await db(page)).ncrs.at(-1);
  expect((await db(page)).ncrs.length).toBe(n0 + 1);
  await w(page, 'toggleFollow', 'insp', 'INS-001');
  await page.evaluate(() => (window as any).markAllRead({ stopPropagation() {} }));
  await w(page, 'doSubmitInsp', id);
  await syncClean(page);
  const api = await apiAs('lead1');
  expect(await serverRecord(api, 'inspections', id)).toMatchObject({ status: 'submitted', assignedTo: 'qc1' });
  expect(await serverRecord(api, 'ncrs', ncr.id)).toMatchObject({ createdBy: 'qc1', inspId: id, status: 'open' });
  // Lead got notified about the new NCR
  const leadNotifs = await (await api.get('/api/v1/sync/pull?cursor=0&limit=1000')).json();
  expect(leadNotifs.changes.some((c: any) => c.collection === 'notifications' && c.data?.ref?.id === ncr.id)).toBe(true);
});

test('QC: works the container load assigned by Lead', async ({ browser }) => {
  const L = await browser.newPage();
  await login(L, 'lead1'); await waitSynced(L);
  await w(L, 'openCreateLoadModal');
  await L.selectOption('#load-po', 'PO-48150');
  await L.selectOption('#load-qc', 'qc1');
  await L.click('button:has-text("Tạo lệnh →")');
  const loadId = (await db(L)).loads.at(-1).id;
  await syncClean(L);
  const ctx = await browser.newContext();
  const Q = await ctx.newPage();
  await login(Q, 'qc1'); await waitSynced(Q);
  await w(Q, 'setLoadItem', loadId, 0, 'pass');
  await w(Q, 'finalizeLoad', loadId);
  await syncClean(Q);
  const api = await apiAs('lead1');
  expect(await serverRecord(api, 'loads', loadId)).toMatchObject({ status: 'done' });
});

test('Merchandiser: read-only, may follow and read notifications', async ({ page }) => {
  await login(page, 'mer1');
  await waitSynced(page);
  expect(await page.evaluate(() => (window as any).can('assign') || (window as any).can('submit'))).toBe(false);
  await w(page, 'toggleFollow', 'insp', 'INS-PLY-56191');
  await page.evaluate(() => (window as any).markAllRead({ stopPropagation() {} }));
  await syncClean(page);
});
