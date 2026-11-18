/**
 * Compact sync indicator ("Offline · 3 phiếu · 8 ảnh") + detail sheet:
 * pending/failed records, photo upload queue, conflicts, storage, backup.
 * No toast spam: status lives in the chip; the sheet is opened on demand.
 */
import type { UserDB, OutboxRow, AttRow, ConflictRow } from '../core/localdb';
import type { Store } from '../core/store';
import type { SyncEngine, SyncState } from '../core/sync';
import { storageEstimate, requestPersistence } from '../core/attachments';
import { exportBackup, importBackup } from './backup';
import { refreshAttStatus } from './photos';

type Ctx = { local: UserDB; store: Store; sync: SyncEngine };

const COLL_LABEL: Record<string, string> = {
  inspections: 'Phiếu kiểm tra', ncrs: 'NCR', capas: 'CAPA', loads: 'Đóng container', notifications: 'Thông báo', shipExceptions: 'Ngoại lệ giao hàng',
};
const fmtTime = (t: number | null) => (t ? new Date(t).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' }) : 'chưa');
const fmtMB = (b: number) => (b / 1048576).toFixed(b > 104857600 ? 0 : 1) + ' MB';

let unsub: (() => void) | null = null;
let lastPhotoCount = -1;

export function chipText(s: SyncState): { text: string; cls: string } {
  const parts: string[] = [];
  if (s.pendingRecords) parts.push(`${s.pendingRecords} phiếu`);
  if (s.pendingPhotos) parts.push(`${s.pendingPhotos} ảnh`);
  const problems = s.failedRecords + s.failedPhotos + s.conflicts;
  if (s.sessionExpired) return { text: 'Cần đăng nhập lại', cls: 'err' };
  // Never claim "synced" before the first successful sync on this device.
  if (s.lastSyncAt == null) {
    if (s.reachable === false) return { text: 'Offline · chưa tải dữ liệu', cls: 'off' };
    return { text: s.syncing ? 'Đang tải dữ liệu…' : 'Chưa đồng bộ', cls: 'busy' };
  }
  if (problems) return { text: `${problems} lỗi đồng bộ`, cls: 'err' };
  if (s.reachable === false) return { text: parts.length ? `Offline · ${parts.join(' · ')} chờ` : 'Offline', cls: 'off' };
  if (s.syncing) return { text: parts.length ? `Đang đồng bộ · ${parts.join(' · ')}` : 'Đang đồng bộ…', cls: 'busy' };
  if (parts.length) return { text: `${parts.join(' · ')} chờ đồng bộ`, cls: 'busy' };
  return { text: 'Đã đồng bộ', cls: 'ok' };
}

export function mountSyncChip(ctx: Ctx) {
  unsub?.();
  unsub = ctx.sync.subscribe((s) => {
    const el = document.getElementById('sync-chip');
    if (el) {
      const { text, cls } = chipText(s);
      el.textContent = text;
      el.className = `sync sync-${cls}`;
      el.title = `Lần đồng bộ gần nhất: ${fmtTime(s.lastSyncAt)}`;
    }
    const n = s.pendingPhotos + s.failedPhotos;
    if (n !== lastPhotoCount) {
      lastPhotoCount = n;
      refreshAttStatus(ctx).then(() => {
        // refresh photo badges in the open view without disturbing a form being edited
        if (!document.querySelector('.insp-footer')) try { refreshAll(); } catch { /* ignore */ }
      });
    }
    if (document.getElementById('sync-sheet')) renderSheet(ctx);
  });
}

export async function openSyncSheet(ctx: Ctx) {
  let el = document.getElementById('sync-sheet');
  if (!el) {
    el = document.createElement('div');
    el.id = 'sync-sheet';
    el.className = 'vhg-sheet-wrap';
    el.innerHTML = `<div class="vhg-sheet-bg"></div><section class="vhg-sheet" role="dialog" aria-modal="true" aria-labelledby="ss-title"><div class="vhg-sheet-body" id="ss-body"></div></section>`;
    el.querySelector('.vhg-sheet-bg')!.addEventListener('click', closeSheet);
    document.body.appendChild(el);
    document.addEventListener('keydown', escClose);
  }
  await renderSheet(ctx);
}

function escClose(e: KeyboardEvent) {
  if (e.key === 'Escape') closeSheet();
}
function closeSheet() {
  document.getElementById('sync-sheet')?.remove();
  document.removeEventListener('keydown', escClose);
}

let rendering = false;
async function renderSheet(ctx: Ctx) {
  if (rendering) return;
  rendering = true;
  try {
    const body = document.getElementById('ss-body');
    if (!body) return;
    const s = ctx.sync.state;
    const outbox = await ctx.local.outbox.orderBy('seq').toArray();
    const conflicts = await ctx.local.conflicts.toArray();
    const atts = (await ctx.local.attachments.where('status').anyOf('pending_upload', 'uploading', 'failed').toArray()).filter((a) => ctx.store.attRefs.has(a.id));
    const est = await storageEstimate();
    const persisted = await navigator.storage?.persisted?.().catch(() => false);
    const keepOriginal = await ctx.local.getMeta('keepOriginal', false);
    const { text, cls } = chipText(s);
    const recs = dedupe(outbox);
    const recordsMissingPhotos = new Set(atts.map((a) => ctx.store.attRefs.get(a.id)).filter(Boolean).map((r) => `${r!.collection}:${r!.id}`));
    body.innerHTML = `
      <header class="ss-head"><h2 id="ss-title">Đồng bộ dữ liệu</h2><button class="sp-close" aria-label="Đóng" id="ss-x">✕</button></header>
      <div class="ss-status sync-${cls}"><b>${esc(text)}</b><span>Lần thành công gần nhất: ${fmtTime(s.lastSyncAt)}</span>
        ${s.lastError ? `<span class="ss-err">${esc(s.lastError)}</span>` : ''}</div>
      <div class="ss-actions"><button class="btn btn-primary" id="ss-sync" ${s.syncing ? 'disabled' : ''}>${s.syncing ? 'Đang đồng bộ…' : 'Đồng bộ ngay'}</button></div>
      <dl class="ss-legend"><div><dt>Đã lưu trên máy</dt><dd>bản ghi chờ gửi lên server</dd></div><div><dt>Đã lưu trên server</dt><dd>không còn trong danh sách bên dưới</dd></div><div><dt>Thiếu ảnh</dt><dd>phiếu đã lên server nhưng còn ảnh chờ tải</dd></div></dl>
      ${conflicts.length ? `<h3 class="ss-h">Xung đột (${conflicts.length})</h3>${conflicts.map(conflictHtml).join('')}` : ''}
      <h3 class="ss-h">Bản ghi chờ đồng bộ (${recs.length})</h3>
      ${recs.length ? `<ul class="ss-list">${recs.map((e) => recordHtml(e, recordsMissingPhotos.has(e.key))).join('')}</ul>` : '<p class="ss-empty">Không có bản ghi nào chờ.</p>'}
      ${[...recordsMissingPhotos].filter((k) => !recs.some((r) => r.key === k)).map((k) => `<p class="ss-note">${esc(labelOf(k))}: đã lên server, <b>còn thiếu ảnh</b></p>`).join('')}
      <h3 class="ss-h">Ảnh chờ tải lên (${atts.length})</h3>
      ${atts.length ? `<ul class="ss-photos">${atts.map((a) => photoHtml(a, s.uploading?.id === a.id)).join('')}</ul>` : '<p class="ss-empty">Tất cả ảnh đã lên server.</p>'}
      <h3 class="ss-h">Thiết bị</h3>
      <div class="ss-dev">
        <div>Dung lượng trình duyệt: ${est ? `${fmtMB(est.usage)} / ${fmtMB(est.quota)}${est.quota && est.usage / est.quota > 0.8 ? ' <b class="ss-warn">— gần đầy</b>' : ''}` : 'không xác định'}</div>
        <div>Lưu trữ bền vững: ${persisted ? 'đã bật' : `chưa bật <button class="btn btn-outline btn-sm" id="ss-persist">Bật</button>`}</div>
        <label class="dz-keep"><input type="checkbox" id="ss-keep" ${keepOriginal ? 'checked' : ''}> Ảnh chất lượng cao (chứng từ / chữ nhỏ) — tốn dung lượng hơn</label>
        <div class="ss-backup"><button class="btn btn-outline btn-sm" id="ss-export">Xuất bản sao lưu dữ liệu chưa đồng bộ</button>
        <label class="btn btn-outline btn-sm">Khôi phục từ tệp…<input type="file" accept="application/json,.json" id="ss-import" hidden></label></div>
        <p class="ss-note">Dữ liệu chưa đồng bộ chỉ nằm trên thiết bị này. Xoá dữ liệu trình duyệt hoặc gỡ ứng dụng sẽ làm mất dữ liệu đó — hãy đồng bộ trước.</p>
      </div>`;
    body.querySelector('#ss-x')!.addEventListener('click', closeSheet);
    body.querySelector('#ss-sync')!.addEventListener('click', () => ctx.sync.sync({ manual: true }));
    body.querySelector('#ss-persist')?.addEventListener('click', async () => {
      toast((await requestPersistence()) ? 'Đã bật lưu trữ bền vững' : 'Trình duyệt chưa cho phép — hãy cài app ra màn hình chính', 'success');
      renderSheet(ctx);
    });
    body.querySelector('#ss-keep')!.addEventListener('change', (e) => ctx.local.setMeta('keepOriginal', (e.target as HTMLInputElement).checked));
    body.querySelector('#ss-export')!.addEventListener('click', () => exportBackup(ctx.local));
    body.querySelector('#ss-import')!.addEventListener('change', async (e) => {
      const f = (e.target as HTMLInputElement).files?.[0];
      if (!f) return;
      try {
        const r = await importBackup(ctx.local, f);
        toast(`Đã khôi phục ${r.records} bản ghi, ${r.attachments} ảnh — đang tải lại…`, 'success');
        setTimeout(() => location.reload(), 1200);
      } catch (err) {
        toast((err as Error).message, 'error');
      }
    });
    body.querySelectorAll<HTMLButtonElement>('[data-act]').forEach((b) => b.addEventListener('click', async () => {
      const { act, arg } = b.dataset;
      if (act === 'retry') await ctx.sync.retryRecord(Number(arg));
      if (act === 'discard') {
        openModal(`<div class="modal-title">Bỏ thay đổi trên máy?</div><div class="modal-sub">Bản ghi sẽ được thay bằng bản trên server. Không thể hoàn tác.</div>
          <div class="modal-footer"><button class="btn btn-outline" onclick="closeModal()">Huỷ</button><button class="btn btn-danger" id="dc-ok">Bỏ thay đổi</button></div>`);
        document.getElementById('dc-ok')!.onclick = async () => { closeModal(); await ctx.sync.discardRecord(Number(arg)); };
      }
      if (act === 'photo-retry') await ctx.sync.retryPhoto(String(arg));
      if (act === 'keep-local' || act === 'keep-server') await ctx.sync.resolveConflict(String(arg), act === 'keep-local' ? 'keep_local' : 'keep_server');
      renderSheet(ctx);
    }));
  } finally {
    rendering = false;
  }
}

function dedupe(rows: OutboxRow[]) {
  const m = new Map<string, OutboxRow>();
  for (const r of rows) {
    const cur = m.get(r.key);
    if (!cur || r.status !== 'pending') m.set(r.key, r); // surface failures/conflicts
  }
  return [...m.values()];
}
const labelOf = (key: string) => {
  const [c, ...id] = key.split(':');
  return `${COLL_LABEL[c] ?? c} ${id.join(':')}`;
};

function recordHtml(e: OutboxRow, missingPhotos: boolean) {
  const st = e.status === 'failed' ? `<span class="badge rejected">Lỗi</span>` : e.status === 'conflict' ? `<span class="badge rejected">Xung đột</span>` : `<span class="badge draft">Đã lưu trên máy</span>`;
  return `<li class="ss-item"><div><b>${esc(labelOf(e.key))}</b> ${st}${missingPhotos ? ' <span class="badge pending">Thiếu ảnh</span>' : ''}
    ${e.op === 'delete' ? '<div class="ss-sub">Xoá</div>' : ''}${e.lastError ? `<div class="ss-sub ss-err">${esc(e.lastError)}</div>` : e.attempts ? `<div class="ss-sub">Đã thử ${e.attempts} lần</div>` : ''}</div>
    ${e.status === 'failed' ? `<div class="ss-btns"><button class="btn btn-outline btn-sm" data-act="retry" data-arg="${e.seq}">Thử lại</button><button class="btn btn-outline btn-sm" data-act="discard" data-arg="${e.seq}">Bỏ thay đổi</button></div>` : ''}</li>`;
}

function photoHtml(a: AttRow, active: boolean) {
  const st = a.status === 'failed' ? 'Lỗi' : active || a.status === 'uploading' ? 'Đang tải lên…' : 'Chờ tải lên';
  return `<li class="ss-ph ${a.status}"><img src="/files/${a.id}/thumb" alt="" loading="lazy"><div><div>${st} · ${(a.size / 1024).toFixed(0)} KB</div>
    ${a.lastError ? `<div class="ss-sub ss-err">${esc(a.lastError)}</div>` : ''}
    ${a.status === 'failed' ? `<button class="btn btn-outline btn-sm" data-act="photo-retry" data-arg="${a.id}">Thử lại</button>` : ''}</div></li>`;
}

function conflictHtml(c: ConflictRow) {
  const fields = c.fields.filter((f) => !f.startsWith('*'));
  const show = (o: unknown) => {
    const s = typeof o === 'string' ? o : JSON.stringify(o);
    return esc(s == null ? '—' : s.length > 140 ? s.slice(0, 140) + '…' : s);
  };
  const isOps = ME?.role === 'admin' || ME?.role === 'lead';
  return `<div class="ss-conf"><b>${esc(labelOf(c.key))}</b>
    <div class="ss-sub">${c.serverDeleted ? 'Bản ghi đã bị xoá trên server trong khi bạn sửa.' : 'Người khác đã sửa cùng nội dung trước khi bạn đồng bộ.'}</div>
    ${fields.length ? `<table class="ss-diff"><thead><tr><th>Trường</th><th>Bản của bạn</th><th>Bản trên server</th></tr></thead><tbody>${fields.slice(0, 8).map((f) => `<tr><td>${esc(f)}</td><td>${show(c.local?.[f])}</td><td>${show(c.server?.[f])}</td></tr>`).join('')}</tbody></table>` : ''}
    <div class="ss-btns">
      ${!c.serverDeleted && (isOps || ME?.role === 'qc') ? `<button class="btn btn-primary btn-sm" data-act="keep-local" data-arg="${c.id}">Giữ bản của tôi</button>` : ''}
      <button class="btn btn-outline btn-sm" data-act="keep-server" data-arg="${c.id}">Dùng bản server</button></div>
    <div class="ss-sub">Ảnh đã chụp trên máy không bị xoá khi chọn bản server.</div></div>`;
}
