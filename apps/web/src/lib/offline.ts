// Kho offline + Sync Engine. Mọi thay đổi ghi vào IndexedDB trước, sau đó mới đồng bộ.
import { openDB, type IDBPDatabase } from 'idb';
import { useSyncExternalStore } from 'react';
import { collectMedia, type Answers } from '@vhg/shared';
import { api, ApiError, get, isNetwork } from './api.ts';

export type SyncState = 'synced' | 'local' | 'queued' | 'syncing' | 'failed' | 'conflict';
export const STATE_LABEL: Record<SyncState, string> = { synced: 'Đã đồng bộ', local: 'Đã lưu trên thiết bị', queued: 'Chờ đồng bộ', syncing: 'Đang đồng bộ', failed: 'Đồng bộ thất bại', conflict: 'Xung đột dữ liệu' };
export interface LocalInsp {
  key: string; userId: string; id: string; detail: any; data: Answers; baseRev: number; state: SyncState; pending: 'save' | 'submit' | null;
  seq: number; op?: { id: string; seq: number; type: string; baseRev: number } | null; error?: string | null; fatal?: boolean; issues?: any[]; server?: { data: Answers; rev: number; at?: string } | null; savedAt: number; /** Tăng khi dữ liệu bị thay từ bên ngoài (server/gộp xung đột) để màn hình nhập liệu nạp lại. */ ext: number;
}
export interface LocalBlob { id: string; userId: string; inspectionId: string; blob: Blob; takenAt: string; uploaded: boolean }
let dbp: Promise<IDBPDatabase> | null = null;
const db = () => (dbp ??= openDB('vhg-qc', 1, { upgrade(d) { d.createObjectStore('kv'); d.createObjectStore('inspections', { keyPath: 'key' }).createIndex('user', 'userId'); d.createObjectStore('blobs', { keyPath: 'id' }).createIndex('insp', 'inspectionId'); } }));
export const kvGet = async (k: string) => (await db()).get('kv', k); export const kvSet = async (k: string, v: any) => (await db()).put('kv', v, k); export const kvDel = async (k: string) => (await db()).delete('kv', k);

let me: string | null = null, records: LocalInsp[] = [], online = navigator.onLine, running = false, again = false, timer: any, fails = 0;
let snap = { records, online, running }; const subs = new Set<() => void>();
const emit = () => { snap = { records: [...records], online, running }; subs.forEach(f => f()); };
export const useOffline = () => useSyncExternalStore(f => { subs.add(f); return () => subs.delete(f); }, () => snap);
const key = (id: string) => `${me}:${id}`;
export const localOf = (id: string) => records.find(r => r.id === id);
export const unsynced = () => records.filter(r => r.state !== 'synced');
// Kênh giữa các tab để tab khác thấy trạng thái mới.
const bc = 'BroadcastChannel' in window ? new BroadcastChannel('vhg-sync') : null; if (bc) bc.onmessage = () => { reload(); };
async function reload() { records = me ? await (await db()).getAllFromIndex('inspections', 'user', me) : []; emit(); }
/** Đọc-sửa-ghi trong một transaction để thao tác nhập liệu và đồng bộ không ghi đè nhau. */
async function update(id: string, fn: (r: LocalInsp | undefined) => LocalInsp | null | undefined): Promise<LocalInsp | null> {
  const tx = (await db()).transaction('inspections', 'readwrite'); const cur = await tx.store.get(key(id)); const n = fn(cur); if (n === undefined) { await tx.done; return cur ?? null; }
  if (n === null) await tx.store.delete(key(id)); else await tx.store.put(n); await tx.done; records = records.filter(r => r.id !== id); if (n) records.push(n); emit(); bc?.postMessage(1); return n;
}

export async function startOffline(userId: string) { me = userId; await reload(); navigator.storage?.persist?.().catch(() => {}); // app bị đóng giữa lúc đồng bộ
  for (const r of records.filter(r => r.state === 'syncing' || r.state === 'local')) await update(r.id, c => c && { ...c, state: 'queued', pending: c.pending ?? 'save' }); void syncNow(); }
export async function stopOffline(purge: boolean) { if (purge && me) { const d = await db(); for (const r of records) if (r.state === 'synced') { await d.delete('inspections', r.key); for (const b of await d.getAllFromIndex('blobs', 'insp', r.id)) await d.delete('blobs', b.id); } } me = null; records = []; emit(); }

/** Lưu bản tải từ server. Không ghi đè dữ liệu chưa đồng bộ trên máy. */
export async function putServer(detail: any) { return update(detail.id, c => (c && c.state !== 'synced' ? { ...c, detail: { ...detail, data: c.detail.data }, ...(detail.can.edit ? {} : { fatal: true, error: 'Phiếu không còn cho phép sửa trên máy chủ' }) } : { key: key(detail.id), userId: me!, id: detail.id, detail, data: detail.data, baseRev: detail.rev, state: 'synced', pending: null, seq: c?.seq ?? 0, savedAt: Date.now(), ext: (c?.ext ?? 0) + (c && c.baseRev === detail.rev && c.detail.status === detail.status ? 0 : 1) })); }
/** `ext` là mốc dữ liệu màn hình đang dựa vào; nếu bản trên máy đã bị thay, gửi với rev cũ để server báo xung đột thay vì ghi đè. */
export async function edit(id: string, data: Answers, ext?: number) { return update(id, c => (c ? { ...c, data, baseRev: ext != null && ext !== c.ext ? Math.max(0, c.baseRev - 1) : c.baseRev, seq: c.seq + 1, state: c.state === 'conflict' ? 'conflict' : 'local', pending: 'save', op: null, savedAt: Date.now(), error: null, issues: undefined } : undefined)); }
export async function enqueue(id: string, type: 'save' | 'submit') { await update(id, c => (c && c.state !== 'conflict' && (type === 'submit' || c.state === 'local' || c.state === 'failed') ? { ...c, state: 'queued', pending: type === 'submit' ? 'submit' : c.pending ?? 'save', error: null, fatal: false, op: c.op?.type === type ? c.op : null } : undefined)); void syncNow(); }
export async function resolveConflict(id: string, data: Answers) { await update(id, c => (c?.server ? { ...c, data, baseRev: c.server.rev, server: null, state: 'queued', pending: c.pending ?? 'save', seq: c.seq + 1, ext: c.ext + 1, op: null, error: null } : undefined)); void syncNow(); }
export async function discardLocal(id: string) { const d = await db(); for (const b of await d.getAllFromIndex('blobs', 'insp', id)) if (!b.uploaded) await d.delete('blobs', b.id); await update(id, () => null); }

// ── Ảnh ──
export async function addBlob(inspectionId: string, blob: Blob) { const b: LocalBlob = { id: crypto.randomUUID(), userId: me!, inspectionId, blob, takenAt: new Date().toISOString(), uploaded: false }; await (await db()).put('blobs', b); return b; }
export const getBlob = async (id: string): Promise<LocalBlob | undefined> => (await db()).get('blobs', id);
const hex = async (b: Blob) => (crypto.subtle ? [...new Uint8Array(await crypto.subtle.digest('SHA-256', await b.arrayBuffer()))].map(x => x.toString(16).padStart(2, '0')).join('') : '');

const DELAYS = [5, 15, 30, 60, 120]; const later = () => { clearTimeout(timer); timer = setTimeout(() => void syncNow(), DELAYS[Math.min(fails, DELAYS.length - 1)] * 1000); };
export async function syncNow(): Promise<void> {
  if (!me) return; if (running) { again = true; return; } running = true; emit();
  try { const work = async () => { do { again = false; await reload(); for (const r of [...records]) if (me && (r.state === 'queued' || (r.state === 'failed' && !r.fatal)) && r.pending) if (!await syncOne(r.id)) return; } while (again); }; navigator.locks ? await navigator.locks.request('vhg-sync', { ifAvailable: true }, async l => { if (l) await work(); else later(); }) : await work(); }
  finally { running = false; emit(); }
}
async function syncOne(id: string): Promise<boolean> {
  // Cố định opId theo nội dung: gửi lại sau khi mất phản hồi vẫn dùng đúng opId cũ.
  const r = await update(id, c => { if (!c || !c.pending) return undefined; const op = c.op && c.op.seq === c.seq && c.op.type === c.pending ? c.op : { id: crypto.randomUUID(), seq: c.seq, type: c.pending, baseRev: c.baseRev }; return { ...c, state: 'syncing', op, error: null }; }); if (!r?.op || r.state !== 'syncing') return true; const op = r.op;
  const settle = (fn: (c: LocalInsp) => LocalInsp) => update(id, c => c && fn(c));
  try {
    const d = await db(); for (const m of collectMedia(r.detail.definition, r.data)) { const b: LocalBlob | undefined = await d.get('blobs', m.id); if (b && !b.uploaded) { await api('PUT', `/attachments/${b.id}?inspection=${id}&takenAt=${encodeURIComponent(b.takenAt)}&sha256=${await hex(b.blob)}`, undefined, { raw: b.blob, timeout: 90000 }); await d.put('blobs', { ...b, uploaded: true }); } }
    const res = await api('POST', '/sync', { opId: op.id, inspectionId: id, type: op.type, baseRev: op.baseRev, data: r.data }, { timeout: 60000 }); setOnline(true); fails = 0;
    if (res.status === 'ok') { const n = await settle(c => (c.seq !== op.seq ? { ...c, baseRev: res.rev, op: null, state: 'queued', pending: c.pending ?? 'save' } : { ...c, baseRev: res.rev, state: 'synced', pending: null, op: null, server: null, issues: undefined, detail: { ...c.detail, rev: res.rev, data: c.data, ...(op.type === 'submit' ? { status: res.inspectionStatus, can: { ...c.detail.can, edit: false } } : { status: c.detail.status === 'assigned' ? 'draft' : c.detail.status }) } })); if (n?.state === 'queued') again = true; if (op.type === 'submit') { get(`/inspections/${id}`).then(putServer).catch(() => {}); window.dispatchEvent(new CustomEvent('vhg-submitted', { detail: { id, code: r.detail.code, result: res.result } })); } }
    else if (res.status === 'conflict') await settle(c => ({ ...c, state: 'conflict', server: { data: res.serverData, rev: res.rev, at: res.updatedAt }, op: null, error: 'Phiếu đã được sửa ở nơi khác' }));
    else if (res.status === 'invalid') await settle(c => ({ ...c, baseRev: res.rev, state: 'failed', fatal: true, pending: null, op: null, issues: res.issues, error: 'Máy chủ từ chối nộp: phiếu còn thiếu hoặc sai dữ liệu. Nội dung đã được lưu nháp.' }));
    else if (res.status === 'missing_media') { const lost: string[] = []; for (const mid of res.missing) { const b = await d.get('blobs', mid); if (b) await d.put('blobs', { ...b, uploaded: false }); else lost.push(mid); } await settle(c => ({ ...c, baseRev: res.rev, op: null, state: 'failed', fatal: lost.length > 0, error: lost.length ? `${lost.length} ảnh không còn trên thiết bị, hãy chụp lại` : 'Ảnh chưa được máy chủ xác nhận, sẽ gửi lại' })); if (!lost.length) { fails++; later(); } }
    return true;
  } catch (e) {
    const net = isNetwork(e), a = e as ApiError; if (net) setOnline(false); const retry = net || a.status >= 500 || a.status === 429 || a.status === 401;
    await settle(c => ({ ...c, state: net ? 'queued' : 'failed', fatal: !retry, error: net ? null : a.message ?? 'Lỗi không xác định' })); if (retry) { fails++; later(); } return !retry;
  }
}
function setOnline(v: boolean) { if (online !== v) { online = v; emit(); } }
addEventListener('online', () => { setOnline(true); fails = 0; void syncNow(); }); addEventListener('offline', () => setOnline(false));
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') void syncNow(); }); setInterval(() => { if (unsynced().some(r => r.pending && !r.fatal)) void syncNow(); }, 60000);

/** Tải trước các phiếu đang được giao (template, PO, danh mục, ảnh) để mở được khi mất mạng. */
export async function prefetch() {
  if (!me) return; const uid = me; const { items } = await get('/inspections?mine=1&status=assigned,draft,returned&limit=100&sort=due'); const ids = new Set(items.map((i: any) => i.id));
  for (const i of items) { if (me !== uid) return; const l = localOf(i.id); if (l && l.baseRev === i.rev && l.detail.status === i.status) continue; const d = await get(`/inspections/${i.id}`); if (me !== uid) return; await putServer(d); const s = await db(); for (const m of collectMedia(d.definition, d.data)) if (!await s.get('blobs', m.id)) try { const blob = await get(`/attachments/${m.id}`); if (blob instanceof Blob) await s.put('blobs', { id: m.id, userId: uid, inspectionId: i.id, blob, takenAt: '', uploaded: true }); } catch { /* xem trực tuyến khi cần */ } }
  const d = await db(); for (const r of [...records]) if (!ids.has(r.id) && r.state === 'synced' && Date.now() - r.savedAt > 3 * 864e5) { for (const b of await d.getAllFromIndex('blobs', 'insp', r.id)) if (b.uploaded) await d.delete('blobs', b.id); await update(r.id, () => null); }
}
/** Thu nhỏ ảnh trước khi lưu: cạnh dài tối đa 1600 px, JPEG. */
export async function shrink(f: Blob): Promise<Blob> {
  let bmp: ImageBitmap; try { bmp = await createImageBitmap(f); } catch { throw new Error('Không đọc được ảnh này. Hãy dùng ảnh JPG, PNG hoặc WebP'); }
  const k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height)); const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k); const g = c.getContext('2d')!; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(bmp, 0, 0, c.width, c.height); bmp.close(); return new Promise((ok, no) => c.toBlob(b => (b ? ok(b) : no(new Error('Không xử lý được ảnh'))), 'image/jpeg', 0.82));
}

/** Danh sách nhà máy / người dùng / sản phẩm cho trường tham chiếu; có bản lưu trên máy để dùng khi mất mạng. */
export async function refList(kind: 'factories' | 'people' | 'products'): Promise<any[]> { try { const d = await get(`/${kind}`); await kvSet(`ref:${kind}`, d); return d; } catch (e) { const c = await kvGet(`ref:${kind}`); if (c) return c; throw e; } }
