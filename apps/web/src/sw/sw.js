/* VHG QC service worker. Built by vite.config.ts (precache list + build id are injected).
 *  - App shell: precached, versioned per build; old shell caches removed on activate.
 *  - Navigations: network first (3 s) → cached index.html (works fully offline).
 *  - /api/*: never cached.
 *  - /files/<id>/<variant>: device IndexedDB (unsynced photos) → file cache → network
 *    (cached after success) → placeholder image when offline (no broken/endless loading).
 *  - Never deletes IndexedDB (business data, photos, sync queue survive updates).
 */
/* global self, caches, indexedDB */
const BUILD = '__BUILD__';
const PRECACHE = __PRECACHE__;
const SHELL = `vhgqc-shell-${BUILD}`;
const FILES = 'vhgqc-files-v1';
const MAX_FILE_ENTRIES = 1500;

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(SHELL);
    await c.addAll(PRECACHE.map((u) => new Request(u, { cache: 'reload' })));
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('vhgqc-shell-') && k !== SHELL) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('message', (e) => {
  if (e.data?.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  if (url.pathname.startsWith('/api/')) return;
  const m = /^\/files\/([0-9a-f-]{36})\/(full|thumb)$/.exec(url.pathname);
  if (m) return e.respondWith(serveFile(req, m[1], m[2]));
  if (req.mode === 'navigate') return e.respondWith(navigate(req));
  e.respondWith((async () => {
    // ignoreVary: app-shell assets are same-origin and static; a server's 'Vary: Origin' (e.g. Vite 6.4
    // preview) must not turn module/crossorigin requests into offline cache misses.
    const hit = await caches.match(req, { ignoreSearch: true, ignoreVary: true });
    return hit || fetch(req);
  })());
});

async function navigate(req) {
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 3000);
    const res = await fetch(req, { signal: ctrl.signal });
    clearTimeout(t);
    if (res.ok) return res;
    throw new Error('bad status');
  } catch {
    return (await caches.match('/index.html', { ignoreSearch: true, ignoreVary: true })) || (await caches.match('/', { ignoreVary: true })) || new Response('Offline', { status: 503 });
  }
}

// ── photos ──
function idbOpen(name) {
  return new Promise((res, rej) => {
    const r = indexedDB.open(name);
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
    r.onupgradeneeded = () => { r.transaction.abort(); rej(new Error('missing db')); };
  });
}
function idbGet(db, store, key) {
  return new Promise((res, rej) => {
    if (!db.objectStoreNames.contains(store)) return res(undefined);
    const r = db.transaction(store, 'readonly').objectStore(store).get(key);
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
async function localBlob(id, variant) {
  try {
    const meta = await idbOpen('vhgqc-meta');
    const s = await idbGet(meta, 'kv', 'session');
    meta.close();
    if (!s?.value?.user?.id) return null;
    const db = await idbOpen(`vhgqc-u-${s.value.user.id}`);
    const a = await idbGet(db, 'attachments', id);
    db.close();
    if (!a) return null;
    return variant === 'thumb' ? a.thumb : a.blob;
  } catch {
    return null;
  }
}

async function serveFile(req, id, variant) {
  const blob = await localBlob(id, variant);
  // Pentest PT-17: a device-local blob is served as an image only, never as a document that could run script.
  const IMAGE = ['image/jpeg', 'image/png', 'image/webp'];
  if (blob) return new Response(blob, { headers: {
    'Content-Type': IMAGE.includes(blob.type) ? blob.type : 'image/jpeg', 'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; sandbox",
  } });
  const cache = await caches.open(FILES);
  const hit = await cache.match(req.url);
  if (hit) return hit;
  try {
    const res = await fetch(req.url, { credentials: 'same-origin' });
    if (res.ok) {
      await cache.put(req.url, res.clone());
      trim(cache);
      return res;
    }
    if (res.status === 404 || res.status === 401) return placeholder(res.status === 401 ? 'Cần đăng nhập' : 'Ảnh chưa có trên server');
    return res;
  } catch {
    return placeholder('Ảnh chưa tải về máy');
  }
}

async function trim(cache) {
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - MAX_FILE_ENTRIES; i++) await cache.delete(keys[i]);
}

function placeholder(text) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="240" viewBox="0 0 320 240"><rect width="320" height="240" fill="#eef0ef"/><g fill="none" stroke="#6b7673" stroke-width="6"><rect x="120" y="70" width="80" height="62" rx="8"/><circle cx="160" cy="101" r="14"/></g><text x="160" y="170" font-family="system-ui,sans-serif" font-size="16" fill="#56625f" text-anchor="middle">${text}</text></svg>`;
  return new Response(svg, { headers: { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'no-store' } });
}
