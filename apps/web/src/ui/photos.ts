/**
 * Photo picking + viewing.
 *  Mobile (coarse pointer): one tap opens the native chooser (camera or library, multi-select).
 *  Desktop: drop zone with drag & drop, paste (Ctrl+V) and file chooser.
 *  Viewer: full-screen, tap-to-zoom, caption, replace — with per-photo sync status.
 */
import type { UserDB } from '../core/localdb';
import type { Store } from '../core/store';
import type { SyncEngine } from '../core/sync';
import { addFiles, attIdOf, fullUrl, requestPersistence, thumbUrlOf, SAFE_FILE_URL } from '../core/attachments';
import { DEFAULT_POLICY, type ImagePolicy } from '../core/image';

type Ctx = { local: UserDB; store: Store; sync: SyncEngine };
const MAX_PER_PICK = 20;
const status = new Map<string, string>(); // attachment id → local status (for badges)

export async function refreshAttStatus(ctx: Ctx) {
  status.clear();
  await ctx.local.attachments.each((a) => status.set(a.id, a.status));
}

/** Small overlay on thumbnails for photos not yet on the server. */
export function photoBadge(url: string): string {
  const id = attIdOf(url);
  const s = id ? status.get(id) : undefined;
  if (!s || s === 'uploaded') return '';
  if (s === 'failed') return '<span class="att-badge err" title="Tải ảnh lên lỗi — mở Đồng bộ để xử lý">!</span>';
  return '<span class="att-badge" title="Ảnh mới lưu trên máy, chờ tải lên">⏳</span>';
}

async function getPolicy(ctx: Ctx): Promise<ImagePolicy> {
  return { ...DEFAULT_POLICY, keepOriginal: await ctx.local.getMeta('keepOriginal', false) };
}

async function ingest(ctx: Ctx, files: File[], cb: (urls: string[]) => void, keepOriginal?: boolean) {
  const imgs = files.filter((f) => f.type.startsWith('image/') || /\.(jpe?g|png|webp|hei[cf])$/i.test(f.name));
  if (!imgs.length) {
    toast('Chưa chọn ảnh nào (chỉ nhận JPG, PNG, WebP, HEIC)', 'error');
    return;
  }
  if (imgs.length > MAX_PER_PICK) toast(`Mỗi lần thêm tối đa ${MAX_PER_PICK} ảnh — đã lấy ${MAX_PER_PICK} ảnh đầu`, 'error');
  const policy = await getPolicy(ctx);
  if (keepOriginal !== undefined) policy.keepOriginal = keepOriginal;
  const prog = progressToast();
  const { urls, errors } = await addFiles(ctx.local, imgs.slice(0, MAX_PER_PICK), policy, (d, t) => prog.update(d < t ? `Đang xử lý ảnh ${d + 1}/${t}…` : ''));
  prog.done();
  errors.forEach((m) => toast(m, 'error'));
  if (!urls.length) return;
  urls.forEach((u) => status.set(attIdOf(u)!, 'pending_upload'));
  requestPersistence();
  // Blobs are durably stored → now attach the references to the record (legacy callback saves it).
  cb(urls);
}

function progressToast() {
  let el: HTMLDivElement | null = null;
  return {
    update(text: string) {
      if (!text) return;
      if (!el) {
        el = document.createElement('div');
        el.className = 'toast';
        el.setAttribute('role', 'status');
        document.getElementById('toast')?.appendChild(el);
      }
      el.textContent = text;
    },
    done() {
      el?.remove();
    },
  };
}

export function pickPhotos(ctx: Ctx, cb: (urls: string[]) => void) {
  const coarse = matchMedia('(pointer: coarse)').matches;
  if (coarse) return openNativePicker(ctx, cb);
  openDropZone(ctx, cb);
}

function openNativePicker(ctx: Ctx, cb: (urls: string[]) => void, keepOriginal?: boolean) {
  const inp = document.createElement('input');
  inp.type = 'file';
  inp.accept = 'image/*,.heic,.heif';
  inp.multiple = true;
  // No `capture` attribute: Android/iOS then offer BOTH camera and photo library.
  inp.style.display = 'none';
  document.body.appendChild(inp);
  ctx.store.commit(); // flush the form before the camera app may evict this tab
  inp.onchange = () => {
    const files = Array.from(inp.files ?? []);
    inp.remove();
    if (files.length) ingest(ctx, files, cb, keepOriginal);
  };
  inp.click();
}

function openDropZone(ctx: Ctx, cb: (urls: string[]) => void) {
  openModal(`<div class="modal-title">Thêm ảnh</div>
    <div class="dropzone" id="dz" tabindex="0">
      <div class="dz-ic" aria-hidden="true">⇪</div>
      <div><b>Kéo thả ảnh vào đây</b> hoặc dán (Ctrl+V)</div>
      <button type="button" class="btn btn-primary btn-sm" id="dz-pick">Chọn ảnh từ máy…</button>
      <div class="dz-hint">JPG, PNG, WebP, HEIC · tối đa ${MAX_PER_PICK} ảnh/lần · 20 MB/ảnh</div>
    </div>
    <label class="dz-keep"><input type="checkbox" id="dz-keep"> Giữ chất lượng cao (ảnh chứng từ, chữ nhỏ)</label>
    <div class="modal-footer"><button type="button" class="btn btn-outline" onclick="closeModal()">Đóng</button></div>`);
  ctx.local.getMeta('keepOriginal', false).then((v) => ((document.getElementById('dz-keep') as HTMLInputElement).checked = !!v));
  const dz = document.getElementById('dz')!;
  const keep = () => (document.getElementById('dz-keep') as HTMLInputElement | null)?.checked ?? false;
  const done = (files: File[]) => {
    const k = keep();
    cleanup();
    closeModal();
    ingest(ctx, files, cb, k);
  };
  const onPaste = (e: ClipboardEvent) => {
    const files = Array.from(e.clipboardData?.files ?? []);
    if (files.length) {
      e.preventDefault();
      done(files);
    }
  };
  const cleanup = () => document.removeEventListener('paste', onPaste);
  document.addEventListener('paste', onPaste);
  dz.focus();
  dz.addEventListener('dragover', (e) => {
    e.preventDefault();
    dz.classList.add('over');
  });
  dz.addEventListener('dragleave', () => dz.classList.remove('over'));
  dz.addEventListener('drop', (e) => {
    e.preventDefault();
    const files = Array.from(e.dataTransfer?.files ?? []);
    if (files.length) done(files);
  });
  document.getElementById('dz-pick')!.onclick = () => {
    const k = keep();
    cleanup();
    closeModal();
    openNativePicker(ctx, cb, k);
  };
  document.getElementById('modal-overlay')!.addEventListener('click', cleanup, { once: true });
}

function canEditPhotoOwner(collection: string, record: Record<string, unknown>): boolean {
  if (!ME || ME.role === 'mer') return false;
  if (collection === 'inspections') return canEditTask(record) && !['submitted', 'approved'].includes(String(record.status));
  if (collection === 'ncrs') return can('photo');
  if (collection === 'loads') return ME.role !== 'qc' || record.assignedTo === ME.id;
  return ME.role === 'admin' || ME.role === 'lead';
}

export async function viewPhoto(ctx: Ctx, url: string) {
  url = String(url ?? '').replace(/\/thumb$/, '/full');
  if (!SAFE_FILE_URL.test(url)) return;
  const id = attIdOf(url);
  const found = ctx.store.findPhoto(url);
  const editable = !!found && canEditPhotoOwner(found.collection, found.record);
  const att = id ? await ctx.local.attachments.get(id) : undefined;
  const st = att ? ({ pending_upload: 'Đã lưu trên máy · chờ tải lên', uploading: 'Đang tải lên…', uploaded: 'Đã lưu trên server', failed: 'Tải lên lỗi: ' + (att.lastError ?? ''), orphan: 'Ảnh không còn gắn với phiếu' } as Record<string, string>)[att.status] : 'Ảnh trên server';
  const caption = String(found?.photo.caption ?? '');
  openModal(`<div class="pv">
    <div class="pv-img" id="pv-img"><img src="${esc(url)}" alt="${esc(caption || 'Ảnh')}"></div>
    <div class="pv-meta"><span class="pv-st">${esc(st ?? '')}</span>${att ? `<span>${att.width}×${att.height} · ${(att.size / 1024).toFixed(0)} KB</span>` : ''}</div>
    ${editable ? `<div class="form-group"><label class="form-label" for="pv-cap">Ghi chú ảnh</label><input class="form-input" id="pv-cap" maxlength="300" value="${esc(caption)}" placeholder="VD: vết nứt góc trái, lô 3"></div>`
      : caption ? `<div class="pv-cap">${esc(caption)}</div>` : ''}
    <div class="modal-footer">
      ${editable ? '<button type="button" class="btn btn-outline" id="pv-replace">Thay ảnh</button>' : ''}
      <button type="button" class="btn ${editable ? 'btn-primary' : 'btn-outline'}" id="pv-close">${editable ? 'Lưu & đóng' : 'Đóng'}</button>
    </div></div>`);
  document.getElementById('modal-box')!.classList.add('modal-photo');
  const box = document.getElementById('pv-img')!;
  box.onclick = () => box.classList.toggle('zoom');
  const close = async () => {
    const inp = document.getElementById('pv-cap') as HTMLInputElement | null;
    if (inp && found && inp.value.trim() !== caption) {
      if (inp.value.trim()) found.photo.caption = inp.value.trim();
      else delete found.photo.caption;
      await ctx.store.commit();
      refreshAll();
    }
    document.getElementById('modal-box')!.classList.remove('modal-photo');
    closeModal();
  };
  document.getElementById('pv-close')!.onclick = close;
  const rep = document.getElementById('pv-replace');
  if (rep && found) {
    rep.onclick = () => {
      document.getElementById('modal-box')!.classList.remove('modal-photo');
      closeModal();
      openNativePicker(ctx, async ([nu]) => {
        if (!nu) return;
        const cur = ctx.store.findPhoto(url);
        if (!cur) return;
        cur.photo.url = nu;
        cur.photo.at = new Date().toISOString();
        cur.photo.by = ME?.id;
        await ctx.store.commit();
        toast('Đã thay ảnh', 'success');
        refreshAll();
      });
    };
  }
}

export { fullUrl, thumbUrlOf };
