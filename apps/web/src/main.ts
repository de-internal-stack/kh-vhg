/**
 * Bootstrap. Runs before the legacy UI script (module + defer scripts keep document order),
 * defines window.__vhg (the bridge used by public/legacy/app.js), then restores the session.
 */
import '@fontsource-variable/geist'; // self-hosted (CSP font-src 'self'); was declared but never loaded
import './styles/legacy.css';
import './styles/app.css';
import { UserDB } from './core/localdb';
import { Store } from './core/store';
import { SyncEngine } from './core/sync';
import { newId } from './core/ids';
import { thumbUrlOf } from './core/attachments';
import * as auth from './core/auth';
import { ApiError, api } from './core/api';
import { registerSW } from './core/pwa';
import { pickPhotos, viewPhoto, photoBadge, refreshAttStatus } from './ui/photos';
import { mountSyncChip, openSyncSheet } from './ui/sync-ui';
import { installSettings } from './ui/settings';
import { confirmLogout } from './ui/logout';
import { installInlineHandlers } from './core/inline-handlers';
import { enrolMfa, loginWithMfa } from './ui/mfa';

// Production CSP has no 'unsafe-inline': run the legacy on*="" handlers through the safe interpreter.
installInlineHandlers();

interface Ctx { local: UserDB; store: Store; sync: SyncEngine; user: auth.User }
let ctx: Ctx | null = null;
let legacyLoaded!: () => void;
const legacyReady = new Promise<void>((r) => (legacyLoaded = r));

const bridge = {
  legacyReady: () => legacyLoaded(),
  getDB: () => ctx!.store.db,
  commit: () => {
    if (!ctx) return Promise.resolve();
    return ctx.store.commit().catch((e) => {
      console.error('[store] commit failed', e);
      const quota = /quota/i.test(String((e as Error)?.name) + String((e as Error)?.message));
      toast(quota ? 'Bộ nhớ thiết bị đầy — chưa lưu được thay đổi!' : 'Không lưu được dữ liệu trên thiết bị!', 'error');
      throw e;
    });
  },
  currentUser: () => (ctx ? { ...ctx.user } : null),
  newId,
  thumbUrl: (u: string) => thumbUrlOf(u),
  pickPhotos: (cb: (urls: string[]) => void) => ctx && pickPhotos(ctx, cb),
  viewPhoto: (url: string) => ctx && viewPhoto(ctx, url),
  photoBadge: (url: string) => photoBadge(url),
  ctx: () => ctx,
  /** Manual PO entry (fallback when Base is not connected): server upsert, then pull so it shows up. */
  savePO: async (id: string, body: unknown) => {
    await api(`/api/v1/admin/pos/${encodeURIComponent(id)}`, { method: 'PUT', body });
    await ctx?.sync.sync({ manual: true });
  },
};
(window as unknown as { __vhg: typeof bridge }).__vhg = bridge;
if ((window as unknown as { __vhgLegacyLoaded?: boolean }).__vhgLegacyLoaded) legacyLoaded();
Object.assign(window, {
  vhgOpenSync: () => ctx && openSyncSheet(ctx),
  vhgLogout: () => ctx && confirmLogout(ctx, endSession),
});

// Autosave: typing in forms mutates the in-memory DB; persist it shortly after, and
// immediately when the page is hidden/closed (camera opened, app switched, tab closed).
let autosaveT: number | null = null;
const autosave = () => {
  if (!ctx) return;
  if (autosaveT) clearTimeout(autosaveT);
  autosaveT = window.setTimeout(() => ctx?.store.commit().catch(() => undefined), 800);
};
document.addEventListener('input', autosave, true);
document.addEventListener('change', autosave, true);
addEventListener('pagehide', () => ctx?.store.commit().catch(() => undefined));

/**
 * Roles that require two-factor authentication must enrol before the app opens (the server refuses
 * every other API until then). Cancelling signs out. Returns the refreshed session, or null.
 */
async function ensureMfaEnrolled(s: auth.SessionInfoT): Promise<auth.SessionInfoT | null> {
  if (!s.user.mfaSetupRequired) return s;
  if (!(await enrolMfa({ required: true }))) {
    await auth.logoutServer();
    return null;
  }
  const r = await auth.restore();
  return r.status === 'online' ? r.session : null;
}

async function startSession(session: { user: auth.User }, opts: { offline?: boolean; resync?: boolean } = {}) {
  const local = new UserDB(session.user.id);
  await local.open();
  const store = new Store(local);
  await store.load();
  const sync = new SyncEngine(store, local, session.user.id);
  ctx = { local, store, sync, user: session.user };
  sync.onRemoteChange = () => {
    refreshAttStatus(ctx!);
    if (!ME) return;
    try {
      refreshAll();
    } catch (e) {
      console.warn('[ui] refresh failed', e);
    }
  };
  sync.onSessionExpired = () => showReloginBanner();
  if (opts.resync) await local.setMeta('cursor', '0');
  doLogin();
  mountSyncChip(ctx);
  installSettings(ctx);
  await refreshAttStatus(ctx);
  // First login on this device: pull data before showing an empty app.
  const first = (await local.getMeta('cursor', '0')) === '0';
  if (first && !opts.offline) {
    // progress shows in the sync chip (a toast here covered the first screen)
    await sync.sync();
  }
  sync.start();
}

/**
 * Server photos cached by the service worker (Cache Storage "vhgqc-files-v1") are not per user and
 * are served without a server round-trip. Drop them whenever the signed-in user ends or changes (VULN-08).
 * Unsynced photos live in the per-user IndexedDB and are not affected.
 */
async function clearFileCache() {
  try {
    await caches.delete('vhgqc-files-v1');
  } catch { /* Cache Storage unavailable */ }
}

async function endSession(wipe: boolean) {
  const c = ctx;
  if (!c) return;
  c.sync.stop();
  await auth.logoutServer();
  await clearFileCache();
  ctx = null;
  doLogout();
  if (wipe) await c.local.delete();
  else c.local.close();
  location.hash = '';
}

function showReloginBanner() {
  if (document.getElementById('relogin-bar')) return;
  const bar = document.createElement('div');
  bar.id = 'relogin-bar';
  bar.className = 'vhg-banner warn';
  bar.innerHTML = `<span>Phiên đăng nhập hết hạn. Dữ liệu vẫn lưu trên máy — đăng nhập lại để đồng bộ.</span><button class="btn btn-primary btn-sm" type="button">Đăng nhập lại</button>`;
  bar.querySelector('button')!.onclick = () => openReloginModal();
  document.body.appendChild(bar);
}

function openReloginModal() {
  if (!ctx) return;
  openModal(`<div class="modal-title">Đăng nhập lại</div>
    <div class="modal-sub">Tài khoản: <b>${esc(ctx.user.username)}</b></div>
    <form id="relogin-form"><div class="form-group"><label class="form-label" for="rl-pw">Mật khẩu</label>
    <input class="form-input" id="rl-pw" type="password" autocomplete="current-password" required></div>
    <div class="login-err" id="rl-err" hidden></div>
    <div class="modal-footer"><button type="button" class="btn btn-outline" onclick="closeModal()">Để sau</button><button class="btn btn-primary">Đăng nhập</button></div></form>`);
  const f = document.getElementById('relogin-form') as HTMLFormElement;
  f.onsubmit = async (ev) => {
    ev.preventDefault();
    const err = document.getElementById('rl-err')!;
    try {
      if (!(await loginWithMfa(ctx!.user.username, (document.getElementById('rl-pw') as HTMLInputElement).value))) return;
      closeModal();
      document.getElementById('relogin-bar')?.remove();
      ctx!.sync.state.sessionExpired = false;
      ctx!.sync.sync({ manual: true });
    } catch (e) {
      err.hidden = false;
      err.textContent = e instanceof ApiError ? e.message : 'Không đăng nhập được';
    }
  };
}

function setupLoginForm(note?: string) {
  const form = document.getElementById('login-form') as HTMLFormElement | null;
  if (!form) return;
  const err = document.getElementById('login-err')!;
  const noteEl = document.getElementById('login-note')!;
  noteEl.textContent = note ?? '';
  form.onsubmit = async (ev) => {
    ev.preventDefault();
    const u = (document.getElementById('login-username') as HTMLInputElement).value.trim();
    const p = (document.getElementById('login-password') as HTMLInputElement).value;
    const btn = document.getElementById('btn-login') as HTMLButtonElement;
    err.hidden = true;
    if (!u || !p) {
      err.hidden = false;
      err.textContent = 'Nhập tên đăng nhập và mật khẩu';
      return;
    }
    btn.disabled = true;
    btn.textContent = 'Đang đăng nhập…';
    try {
      const first = await loginWithMfa(u, p);
      if (!first) return; // 2FA prompt cancelled
      const s = await ensureMfaEnrolled(first);
      if (!s) return;
      (document.getElementById('login-password') as HTMLInputElement).value = '';
      await clearFileCache(); // a previous user's session may have ended without a logout
      await startSession(s);
    } catch (e) {
      err.hidden = false;
      err.textContent = e instanceof ApiError ? (e.kind === 'network' ? 'Cần có mạng để đăng nhập lần đầu.' : e.message) : 'Không đăng nhập được';
    } finally {
      btn.disabled = false;
      btn.textContent = 'Đăng nhập';
    }
  };
}

async function boot() {
  await legacyReady;
  registerSW(() => (ctx ? ctx.store.commit().then(() => undefined) : Promise.resolve()));
  let res: auth.RestoreResult;
  try {
    res = await auth.restore();
  } catch {
    res = { status: 'none' };
  }
  if (res.status === 'online') {
    const s = await ensureMfaEnrolled(res.session);
    if (s) await startSession(s, { resync: res.roleChanged });
    else document.getElementById('login-screen')!.style.display = 'grid';
  }
  else if (res.status === 'offline') await startSession(res.session, { offline: true });
  else {
    document.getElementById('login-screen')!.style.display = 'grid';
    setupLoginForm(res.status === 'expired' ? res.reason : undefined);
    if (res.status === 'expired' && res.session) (document.getElementById('login-username') as HTMLInputElement).value = res.session.user.username;
  }
  if (res.status !== 'none' && res.status !== 'expired') setupLoginForm();
  document.documentElement.classList.add('vhg-ready');
}

boot().catch((e) => {
  console.error(e);
  document.body.insertAdjacentHTML('afterbegin', '<div class="vhg-banner err">Không khởi động được ứng dụng. Hãy tải lại trang.</div>');
});
