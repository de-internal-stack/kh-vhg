/**
 * Two-factor authentication UI (P3): code prompt at login, enrolment (secret + otpauth link,
 * confirmation code, one-time display of recovery codes), and the "my security" card in settings.
 * All server values are escaped; no inline handlers (CSP).
 */
import { api, ApiError } from '../core/api';
import * as auth from '../core/auth';

const groups = (s: string) => s.replace(/(.{4})/g, '$1 ').trim();

/** Ask for a 6-digit code (or a recovery code). Resolves null when the user cancels. */
export function askMfaCode(message?: string): Promise<string | null> {
  return new Promise((resolve) => {
    openModal(`<div class="modal-title">Xác thực 2 lớp</div>
      <div class="modal-sub">Nhập mã 6 số trong ứng dụng xác thực (Google Authenticator, Microsoft Authenticator…) hoặc một mã khôi phục.</div>
      <form id="mfa-f"><div class="form-group"><label class="form-label" for="mfa-code">Mã xác thực</label>
      <input class="form-input" id="mfa-code" inputmode="numeric" autocomplete="one-time-code" maxlength="20" required></div>
      <div class="login-err" id="mfa-err" ${message ? '' : 'hidden'}>${esc(message ?? '')}</div>
      <div class="modal-footer"><button type="button" class="btn btn-outline" id="mfa-cancel">Huỷ</button><button class="btn btn-primary">Xác nhận</button></div></form>`);
    const input = document.getElementById('mfa-code') as HTMLInputElement;
    input.focus();
    document.getElementById('mfa-cancel')!.addEventListener('click', () => { closeModal(); resolve(null); });
    (document.getElementById('mfa-f') as HTMLFormElement).onsubmit = (e) => {
      e.preventDefault();
      const v = input.value.trim();
      if (!v) return;
      closeModal();
      resolve(v);
    };
  });
}

/** Password login, then the second step when the account has 2FA. Throws on failure, null on cancel. */
export async function loginWithMfa(username: string, password: string): Promise<auth.SessionInfoT | null> {
  try {
    return await auth.login(username, password);
  } catch (e) {
    if (!(e instanceof auth.MfaRequired)) throw e;
    let msg: string | undefined;
    for (let i = 0; i < 5; i++) {
      const code = await askMfaCode(msg);
      if (!code) return null;
      try {
        return await auth.loginMfa(e.mfaToken, code);
      } catch (err) {
        if (err instanceof ApiError && err.code === 'mfa_invalid') { msg = 'Mã không đúng — thử lại'; continue; }
        throw err;
      }
    }
    throw new Error('Nhập sai mã quá nhiều lần — hãy đăng nhập lại');
  }
}

/**
 * Enrolment. `required`: the role must use 2FA — no "later" button, only enrol or sign out.
 * Resolves true once enabled.
 */
export async function enrolMfa(opts: { required: boolean; onSignOut?: () => void }): Promise<boolean> {
  let setup: { secret: string; otpauthUrl: string };
  try {
    setup = await api('/api/v1/auth/mfa/setup', { body: {} });
  } catch (e) {
    toast((e as Error).message, 'error');
    return false;
  }
  return new Promise((resolve) => {
    openModal(`<div class="modal-title">Bật xác thực 2 lớp</div>
      ${opts.required ? '<div class="modal-sub"><b>Vai trò của bạn bắt buộc dùng xác thực 2 lớp.</b></div>' : ''}
      <ol class="mfa-steps">
        <li>Cài ứng dụng xác thực trên điện thoại (Google Authenticator, Microsoft Authenticator, 2FAS…).</li>
        <li>Trên điện thoại: <a href="${esc(setup.otpauthUrl)}" rel="noopener">mở liên kết thiết lập</a>, hoặc chọn “Nhập khoá thủ công” và gõ khoá:
          <div class="mfa-secret"><code>${esc(groups(setup.secret))}</code></div></li>
        <li>Nhập mã 6 số ứng dụng hiển thị:</li>
      </ol>
      <form id="mfa-en"><div class="form-group"><input class="form-input" id="mfa-en-code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="[0-9]{6}" required aria-label="Mã 6 số"></div>
      <div class="login-err" id="mfa-en-err" hidden></div>
      <div class="modal-footer">${opts.required ? '<button type="button" class="btn btn-outline" id="mfa-en-out">Đăng xuất</button>' : '<button type="button" class="btn btn-outline" id="mfa-en-cancel">Để sau</button>'}<button class="btn btn-primary">Bật</button></div></form>`);
    document.getElementById('mfa-en-cancel')?.addEventListener('click', () => { closeModal(); resolve(false); });
    document.getElementById('mfa-en-out')?.addEventListener('click', () => { closeModal(); resolve(false); opts.onSignOut?.(); });
    (document.getElementById('mfa-en') as HTMLFormElement).onsubmit = async (e) => {
      e.preventDefault();
      const err = document.getElementById('mfa-en-err')!;
      try {
        const r = await api<{ recoveryCodes: string[] }>('/api/v1/auth/mfa/enable', { body: { code: (document.getElementById('mfa-en-code') as HTMLInputElement).value.trim() } });
        showRecoveryCodes(r.recoveryCodes, () => resolve(true));
      } catch (ex) {
        err.hidden = false;
        err.textContent = (ex as Error).message;
      }
    };
  });
}

function showRecoveryCodes(codes: string[], done: () => void) {
  openModal(`<div class="modal-title">Mã khôi phục</div>
    <div class="modal-sub">Mỗi mã dùng được <b>một lần</b> khi mất điện thoại. Hãy lưu vào nơi an toàn (trình quản lý mật khẩu) — mã sẽ không hiển thị lại.</div>
    <div class="mfa-codes">${codes.map((c) => `<code>${esc(c)}</code>`).join('')}</div>
    <div class="modal-footer"><button type="button" class="btn btn-outline" id="mfa-copy">Sao chép</button><button type="button" class="btn btn-primary" id="mfa-done">Tôi đã lưu</button></div>`);
  document.getElementById('mfa-copy')!.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(codes.join('\n')); toast('Đã sao chép', 'success'); } catch { toast('Không sao chép được — hãy ghi lại thủ công', 'error'); }
  });
  document.getElementById('mfa-done')!.addEventListener('click', () => { closeModal(); toast('Đã bật xác thực 2 lớp', 'success'); done(); });
}

/** "Bảo mật tài khoản" card for the settings page. */
export function securityCardHtml(me: { mfaEnabled?: boolean }, required: boolean) {
  return `<div class="card" style="margin-top:14px"><b>Xác thực 2 lớp của tôi</b>
    <div class="info-row"><span class="info-label">Trạng thái</span><span class="info-value">${me.mfaEnabled ? '<span class="badge approved">Đang bật</span>' : '<span class="badge rejected">Chưa bật</span>'}</span></div>
    <div class="ss-btns" style="margin-top:8px">${me.mfaEnabled
      ? (required ? '<span class="ss-sub">Bắt buộc với vai trò của bạn</span>' : '<button class="btn btn-outline btn-sm" id="mfa-off">Tắt</button>')
      : '<button class="btn btn-primary btn-sm" id="mfa-on">Bật xác thực 2 lớp</button>'}</div></div>`;
}

export function bindSecurityCard(onChange: () => void) {
  document.getElementById('mfa-on')?.addEventListener('click', async () => { if (await enrolMfa({ required: false })) onChange(); });
  document.getElementById('mfa-off')?.addEventListener('click', () => {
    openModal(`<div class="modal-title">Tắt xác thực 2 lớp</div><form id="mfa-off-f">
      <div class="form-group"><label class="form-label" for="mo-pw">Mật khẩu</label><input class="form-input" id="mo-pw" type="password" autocomplete="current-password" required></div>
      <div class="form-group"><label class="form-label" for="mo-code">Mã xác thực</label><input class="form-input" id="mo-code" inputmode="numeric" autocomplete="one-time-code" required></div>
      <div class="login-err" id="mo-err" hidden></div>
      <div class="modal-footer"><button type="button" class="btn btn-outline" id="mo-cancel">Huỷ</button><button class="btn btn-danger">Tắt</button></div></form>`);
    document.getElementById('mo-cancel')!.addEventListener('click', () => closeModal());
    (document.getElementById('mfa-off-f') as HTMLFormElement).onsubmit = async (e) => {
      e.preventDefault();
      try {
        await api('/api/v1/auth/mfa/disable', { body: { password: (document.getElementById('mo-pw') as HTMLInputElement).value, code: (document.getElementById('mo-code') as HTMLInputElement).value.trim() } });
        closeModal();
        toast('Đã tắt xác thực 2 lớp', 'success');
        onChange();
      } catch (ex) {
        const err = document.getElementById('mo-err')!;
        err.hidden = false;
        err.textContent = (ex as Error).message;
      }
    };
  });
}
