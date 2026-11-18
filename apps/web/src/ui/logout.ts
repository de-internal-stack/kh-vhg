import type { UserDB } from '../core/localdb';
import type { SyncEngine } from '../core/sync';
import { exportBackup } from './backup';

type Ctx = { local: UserDB; sync: SyncEngine };

/** Logout with an unsynced-data guard. Unsynced data is never deleted silently. */
export async function confirmLogout(ctx: Ctx, end: (wipe: boolean) => Promise<void>) {
  await ctx.sync.refreshCounts();
  const s = ctx.sync.state;
  const pending = s.pendingRecords + s.failedRecords + s.conflicts;
  const photos = s.pendingPhotos + s.failedPhotos;
  if (!pending && !photos) {
    openModal(`<div class="modal-title">Đăng xuất?</div>
      <div class="modal-sub">Mọi dữ liệu đã được đồng bộ lên server.</div>
      <label class="dz-keep"><input type="checkbox" id="lo-wipe" checked> Xoá dữ liệu của tôi khỏi thiết bị này (máy dùng chung)</label>
      <div class="modal-footer"><button class="btn btn-outline" onclick="closeModal()">Huỷ</button><button class="btn btn-primary" id="lo-ok">Đăng xuất</button></div>`);
    document.getElementById('lo-ok')!.onclick = async () => {
      const wipe = (document.getElementById('lo-wipe') as HTMLInputElement).checked;
      closeModal();
      await end(wipe);
    };
    return;
  }
  openModal(`<div class="modal-title">Còn dữ liệu chưa đồng bộ</div>
    <div class="modal-sub">${pending ? `<b>${pending}</b> phiếu/bản ghi` : ''}${pending && photos ? ' và ' : ''}${photos ? `<b>${photos}</b> ảnh` : ''} chưa lên server.
    Nếu đăng xuất, dữ liệu vẫn được <b>giữ trên thiết bị này</b> và sẽ đồng bộ khi bạn đăng nhập lại — nhưng chưa ai khác thấy được.</div>
    <div class="lo-actions">
      <button class="btn btn-primary" id="lo-sync">Đồng bộ ngay</button>
      <button class="btn btn-outline" id="lo-export">Xuất bản sao lưu</button>
    </div>
    <div class="modal-footer"><button class="btn btn-outline" onclick="closeModal()">Huỷ</button><button class="btn btn-danger" id="lo-anyway">Vẫn đăng xuất (giữ dữ liệu trên máy)</button></div>`);
  document.getElementById('lo-sync')!.onclick = async () => {
    closeModal();
    await ctx.sync.sync({ manual: true });
    confirmLogout(ctx, end);
  };
  document.getElementById('lo-export')!.onclick = () => exportBackup(ctx.local);
  document.getElementById('lo-anyway')!.onclick = async () => {
    closeModal();
    await end(false);
  };
}
