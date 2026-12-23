/**
 * Service worker registration + safe updates:
 *  - a new version waits until the user taps "Cập nhật" (never reloads mid-entry);
 *  - before reloading, pending in-memory edits are committed to IndexedDB;
 *  - IndexedDB (records, photos, sync queue) is never touched by an update.
 * Also: image fallback for pages not (yet) controlled by the SW — local photos are
 * resolved from IndexedDB into object URLs, which are revoked when the image goes away.
 */
import { localBlob } from './attachments';
import type { UserDB } from './localdb';

export function registerSW(flush: () => Promise<void>) {
  installImageFallback();
  if (!('serviceWorker' in navigator) || import.meta.env.DEV) return;
  // Free ngrok tunnels answer the SW script fetch with an HTML interstitial → noisy MIME error; skip there.
  if (/\.ngrok(-free)?\.(app|dev|io)$/.test(location.hostname)) {
    // A worker installed here earlier would keep serving a stale app forever (no register → no update check):
    // remove it, then reload once so this tab runs the current build.
    navigator.serviceWorker.getRegistrations().then(async (rs) => {
      if (!rs.length) return;
      await Promise.all(rs.map((r) => r.unregister()));
      if (navigator.serviceWorker.controller && !sessionStorage.getItem('vhg-sw-gone')) {
        sessionStorage.setItem('vhg-sw-gone', '1');
        location.reload();
      }
    }).catch(() => {});
    return;
  }
  navigator.serviceWorker.register('/sw.js', { scope: '/' }).then((reg) => {
    const offer = (w: ServiceWorker) => showUpdateBanner(async () => {
      await flush();
      w.postMessage({ type: 'SKIP_WAITING' });
    });
    if (reg.waiting && navigator.serviceWorker.controller) offer(reg.waiting);
    reg.addEventListener('updatefound', () => {
      const w = reg.installing;
      w?.addEventListener('statechange', () => {
        if (w.state === 'installed' && navigator.serviceWorker.controller) offer(w);
      });
    });
    setInterval(() => reg.update().catch(() => undefined), 60 * 60 * 1000);
  }).catch((e) => console.warn('[sw] register failed', e));
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloading || !updateAccepted) return;
    reloading = true;
    location.reload();
  });
}

let updateAccepted = false;
function showUpdateBanner(apply: () => Promise<void>) {
  if (document.getElementById('upd-bar')) return;
  const bar = document.createElement('div');
  bar.id = 'upd-bar';
  bar.className = 'vhg-banner';
  bar.innerHTML = '<span>Có phiên bản mới của ứng dụng.</span><button class="btn btn-primary btn-sm" type="button">Cập nhật</button><button class="btn btn-outline btn-sm" type="button" aria-label="Để sau">Để sau</button>';
  const [ok, later] = bar.querySelectorAll('button');
  ok.onclick = async () => {
    updateAccepted = true;
    ok.disabled = true;
    await apply();
  };
  later.onclick = () => bar.remove();
  document.body.appendChild(bar);
}

const FILE_RE = /\/files\/([0-9a-f-]{36})\/(full|thumb)$/;
const objectUrls = new Map<HTMLImageElement, string>();

function installImageFallback() {
  document.addEventListener('error', async (ev) => {
    const img = ev.target;
    if (!(img instanceof HTMLImageElement) || img.dataset.vhgFb) return;
    const m = FILE_RE.exec(new URL(img.src, location.href).pathname);
    if (!m) return;
    img.dataset.vhgFb = '1';
    const db = (window as unknown as { __vhg?: { ctx: () => { local: UserDB } | null } }).__vhg?.ctx()?.local;
    const blob = db ? await localBlob(db, m[1], m[2] as 'full' | 'thumb') : null;
    if (blob) {
      const u = URL.createObjectURL(blob);
      objectUrls.set(img, u);
      img.src = u;
    } else {
      img.classList.add('img-missing');
      img.alt = 'Ảnh chưa tải về thiết bị';
    }
  }, true);
  // Free object URLs of images removed from the DOM (re-renders happen often).
  setInterval(() => {
    for (const [img, u] of objectUrls) if (!img.isConnected) {
      URL.revokeObjectURL(u);
      objectUrls.delete(img);
    }
  }, 15000);
}
