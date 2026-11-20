/** Admin "Cài đặt": user accounts & roles (replaces the prototype's "Reset demo data"). */
import { api, ApiError } from '../core/api';
import type { UserDB } from '../core/localdb';
import type { SyncEngine } from '../core/sync';
import { bindSecurityCard, securityCardHtml } from './mfa';

type Ctx = { local: UserDB; sync: SyncEngine; user: { id: string } };
interface AdminUser { id: string; username: string; name: string; role: string; org: string | null; active: boolean; mfaEnabled?: boolean }
interface SystemInfo { status: string; db?: boolean; storage?: boolean; storageDriver?: string; mfaAvailable: boolean; mfaRequiredRoles: string[] }
const ROLE = { admin: 'Admin', lead: 'Lead QC', qc: 'QC', mer: 'Merchandiser' } as Record<string, string>;

export function installSettings(ctx: Ctx) {
  (window as unknown as { renderSettings: () => void }).renderSettings = () => render(ctx);
}

/** Never leave the page on "Đang tải…": any failure while building it shows an error card instead. */
async function render(ctx: Ctx) {
  try {
    await renderPage(ctx);
  } catch (e) {
    console.error('settings render failed', e);
    setPage('Cài đặt', `<div class="card"><div class="empty-state"><p>Không tải được trang Cài đặt: ${esc((e as Error)?.message ?? e)}</p></div></div>`);
  }
}

/** Tolerate a missing/partial /admin/system response (older API, proxy error page, etc.). */
export function normalizeSystem(raw: unknown): SystemInfo | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  return {
    status: typeof r.status === 'string' ? r.status : '',
    db: typeof r.db === 'boolean' ? r.db : undefined,
    storage: typeof r.storage === 'boolean' ? r.storage : undefined,
    storageDriver: typeof r.storageDriver === 'string' ? r.storageDriver : undefined,
    mfaAvailable: r.mfaAvailable === true,
    mfaRequiredRoles: Array.isArray(r.mfaRequiredRoles) ? r.mfaRequiredRoles.filter((x): x is string => typeof x === 'string') : [],
  };
}

const okText = (v: boolean | undefined) => (v === undefined ? 'Không xác định' : v ? 'OK' : 'Lỗi');

async function renderPage(ctx: Ctx) {
  setPage('Cài đặt', `<div class="card"><div class="empty-state"><p>Đang tải…</p></div></div>`);
  let users: AdminUser[] = [];
  // Production hides infrastructure details on the public /api/health: admins read /admin/system.
  let health: SystemInfo | null = null;
  try {
    [users, health] = await Promise.all([
      api<{ users: AdminUser[] }>('/api/v1/admin/users').then((r) => (Array.isArray(r?.users) ? r.users : [])),
      api<unknown>('/api/v1/admin/system').then(normalizeSystem, () => null),
    ]);
  } catch (e) {
    setPage('Cài đặt', `<div class="card"><div class="empty-state"><p>${esc(e instanceof ApiError && e.kind === 'network' ? 'Quản lý tài khoản cần kết nối mạng.' : (e as Error).message)}</p></div></div>`);
    return;
  }
  const rows = users.map((u) => `<tr>
      <td data-label="Tên"><b>${esc(u.name)}</b>${u.org ? `<div class="ss-sub">${esc(u.org)}</div>` : ''}</td>
      <td data-label="Đăng nhập">${esc(u.username)}</td>
      <td data-label="Vai trò"><select class="form-select" data-role="${esc(u.id)}" ${u.id === ctx.user.id ? 'disabled' : ''}>${Object.entries(ROLE).map(([k, v]) => `<option value="${k}" ${k === u.role ? 'selected' : ''}>${v}</option>`).join('')}</select></td>
      <td data-label="Trạng thái">${u.active ? '<span class="badge approved">Hoạt động</span>' : '<span class="badge rejected">Đã khoá</span>'}</td>
      <td data-label="2FA">${u.mfaEnabled ? '<span class="badge approved">Bật</span>' : '<span class="ss-sub">—</span>'}</td>
      <td data-label=""><div class="ss-btns"><button class="btn btn-outline btn-sm" data-pw="${esc(u.id)}">Đặt lại mật khẩu</button>
        ${u.mfaEnabled && u.id !== ctx.user.id ? `<button class="btn btn-outline btn-sm" data-mfa-reset="${esc(u.id)}">Đặt lại 2FA</button>` : ''}
        ${u.id === ctx.user.id ? '' : `<button class="btn btn-outline btn-sm" data-active="${esc(u.id)}" data-v="${u.active ? '0' : '1'}">${u.active ? 'Khoá' : 'Mở khoá'}</button>`}</div></td></tr>`).join('');
  setPage('Cài đặt', `
    <div class="card"><div class="set-head"><b>Tài khoản (${users.length})</b><button class="btn btn-primary btn-sm" id="u-new">+ Thêm tài khoản</button></div>
      <div class="tbl-wrap"><table class="tbl-stack set-users"><thead><tr><th>Tên</th><th>Đăng nhập</th><th>Vai trò</th><th>Trạng thái</th><th>2FA</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>
      <p class="ss-note">Đổi vai trò hoặc khoá tài khoản sẽ đăng xuất người đó trên mọi thiết bị; thiết bị đang offline sẽ bị kiểm tra lại quyền khi có mạng.</p></div>
    ${health?.mfaAvailable ? securityCardHtml(users.find((u) => u.id === ctx.user.id) ?? {}, health.mfaRequiredRoles.includes('admin')) : ''}
    <div class="card" style="margin-top:14px"><b>Hệ thống</b>
      <div class="info-row"><span class="info-label">Máy chủ</span><span class="info-value">${health ? (health.status === 'ok' ? 'Hoạt động' : health.status ? 'Có lỗi' : 'Không xác định') : 'Không truy cập được'}</span></div>
      <div class="info-row"><span class="info-label">Cơ sở dữ liệu</span><span class="info-value">${health ? okText(health.db) : '—'}</span></div>
      <div class="info-row"><span class="info-label">Kho ảnh</span><span class="info-value">${health ? `${esc(health.storageDriver ? health.storageDriver.toUpperCase() : 'Không xác định')} · ${okText(health.storage)}` : '—'}</span></div>
      <div class="info-row"><span class="info-label">Phiên bản</span><span class="info-value">vhg-qc ${esc(__APP_VERSION__)}</span></div>
      <div class="info-row"><span class="info-label">Xác thực 2 lớp</span><span class="info-value">${health ? (health.mfaAvailable ? `Sẵn sàng${health.mfaRequiredRoles.length ? ` · bắt buộc: ${esc(health.mfaRequiredRoles.join(', '))}` : ''}` : 'Chưa cấu hình (MFA_KEY)') : '—'}</span></div>
    </div>`);
  const pc = document.getElementById('page-content')!;
  pc.querySelector('#u-new')!.addEventListener('click', () => userForm(ctx));
  pc.querySelectorAll<HTMLSelectElement>('select[data-role]').forEach((s) => s.addEventListener('change', () => patch(ctx, s.dataset.role!, { role: s.value }, 'Đã đổi vai trò')));
  pc.querySelectorAll<HTMLButtonElement>('[data-active]').forEach((b) => b.addEventListener('click', () => patch(ctx, b.dataset.active!, { active: b.dataset.v === '1' }, b.dataset.v === '1' ? 'Đã mở khoá' : 'Đã khoá tài khoản')));
  pc.querySelectorAll<HTMLButtonElement>('[data-pw]').forEach((b) => b.addEventListener('click', () => resetPw(ctx, b.dataset.pw!)));
  pc.querySelectorAll<HTMLButtonElement>('[data-mfa-reset]').forEach((b) => b.addEventListener('click', () => {
    if (confirm('Đặt lại xác thực 2 lớp? Người dùng sẽ bị đăng xuất và phải thiết lập lại (dùng khi mất điện thoại).')) patch(ctx, b.dataset.mfaReset!, { mfaReset: true }, 'Đã đặt lại 2FA');
  }));
  bindSecurityCard(() => render(ctx));
}

async function patch(ctx: Ctx, id: string, body: Record<string, unknown>, ok: string) {
  try {
    await api(`/api/v1/admin/users/${encodeURIComponent(id)}`, { method: 'PATCH', body });
    toast(ok, 'success');
    ctx.sync.sync();
  } catch (e) {
    toast((e as Error).message, 'error');
  }
  render(ctx);
}

function resetPw(ctx: Ctx, id: string) {
  openModal(`<div class="modal-title">Đặt lại mật khẩu</div><form id="pw-f">
    <div class="form-group"><label class="form-label" for="pw-v">Mật khẩu mới (≥ 10 ký tự)</label><input class="form-input" id="pw-v" type="password" autocomplete="new-password" minlength="10" required></div>
    <div class="modal-footer"><button type="button" class="btn btn-outline" onclick="closeModal()">Huỷ</button><button class="btn btn-primary">Lưu</button></div></form>`);
  (document.getElementById('pw-f') as HTMLFormElement).onsubmit = async (e) => {
    e.preventDefault();
    closeModal();
    await patch(ctx, id, { password: (document.getElementById('pw-v') as HTMLInputElement)?.value ?? '' }, 'Đã đặt lại mật khẩu');
  };
}

function userForm(ctx: Ctx) {
  openModal(`<div class="modal-title">Thêm tài khoản</div><form id="u-f" novalidate>
    <div class="form-group"><label class="form-label" for="u-name">Họ tên *</label><input class="form-input" id="u-name" required maxlength="100"></div>
    <div class="ci-2col"><div class="form-group"><label class="form-label" for="u-username">Tên đăng nhập *</label><input class="form-input" id="u-username" autocapitalize="none" required pattern="[a-z0-9._-]{3,50}" aria-describedby="u-username-h"><div class="field-hint" id="u-username-h">3–50 ký tự: chữ thường, số, . _ -</div></div>
    <div class="form-group"><label class="form-label" for="u-role">Vai trò *</label><select class="form-select" id="u-role">${Object.entries(ROLE).map(([k, v]) => `<option value="${k}" ${k === 'qc' ? 'selected' : ''}>${v}</option>`).join('')}</select></div></div>
    <div class="ci-2col"><div class="form-group"><label class="form-label" for="u-org">Đơn vị</label><input class="form-input" id="u-org" maxlength="100" placeholder="VD: Outsourcing"></div>
    <div class="form-group"><label class="form-label" for="u-pw">Mật khẩu tạm *</label><input class="form-input" id="u-pw" type="password" autocomplete="new-password" minlength="10" required aria-describedby="u-pw-h"><div class="field-hint" id="u-pw-h">Ít nhất 10 ký tự</div></div></div>
    <div class="login-err" id="u-err" hidden></div>
    <div class="modal-footer"><button type="button" class="btn btn-outline" onclick="closeModal()">Huỷ</button><button class="btn btn-primary" id="u-save">Tạo tài khoản</button></div></form>`);
  const f = document.getElementById('u-f') as HTMLFormElement;
  // BUG-21: validate while typing (lỗi hiện ngay dưới ô, không đợi bấm Tạo).
  const live = (id: string, ok: (x: string) => boolean, bad: string, good: string) => {
    const el = document.getElementById(id) as HTMLInputElement, h = document.getElementById(id + '-h')!;
    el.addEventListener('input', () => {
      const x = el.value, fine = ok(x);
      el.setAttribute('aria-invalid', String(!!x && !fine));
      h.textContent = !x || fine ? good : bad;
      h.classList.toggle('bad', !!x && !fine);
    });
  };
  live('u-username', (x) => /^[a-z0-9._-]{3,50}$/.test(x.trim().toLowerCase()), 'Chỉ dùng chữ thường không dấu, số, . _ - và dài 3–50 ký tự', '3–50 ký tự: chữ thường, số, . _ -');
  live('u-pw', (x) => x.length >= 10, 'Mật khẩu cần ít nhất 10 ký tự', 'Ít nhất 10 ký tự');
  f.onsubmit = async (e) => {
    e.preventDefault();
    const v = (id: string) => (document.getElementById(id) as HTMLInputElement).value.trim();
    const err = document.getElementById('u-err')!;
    const btn = document.getElementById('u-save') as HTMLButtonElement;
    if (btn.disabled) return; // no double submit
    btn.disabled = true;
    try {
      await api('/api/v1/admin/users', { body: { name: v('u-name'), username: v('u-username').toLowerCase(), role: v('u-role'), org: v('u-org') || undefined, password: (document.getElementById('u-pw') as HTMLInputElement).value } });
      closeModal();
      toast('Đã tạo tài khoản', 'success');
      ctx.sync.sync();
      render(ctx);
    } catch (ex) {
      err.hidden = false;
      err.textContent = (ex as Error).message;
      btn.disabled = false;
    }
  };
}
