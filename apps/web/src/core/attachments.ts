/**
 * Attachment store on the device. A photo is only referenced by a record AFTER its Blob
 * has been durably written to IndexedDB, so "saved" really means saved.
 * URLs are stable: /files/<uuid>/full | /files/<uuid>/thumb (served by the service worker
 * from IndexedDB when local, otherwise from the server with permission checks).
 */
import type { AttRow, UserDB } from './localdb';
import { uuid } from './ids';
import { processImage, ImageProcessError, type ImagePolicy, DEFAULT_POLICY } from './image';

export const fullUrl = (id: string) => `/files/${id}/full`;
/** The only photo URL shape the app ever produces; anything else in synced data is untrusted. */
export const SAFE_FILE_URL = /^\/files\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/(full|thumb)$/;
export const PHOTO_PLACEHOLDER = '/icons/icon-192.png';
/** Thumbnail URL for rendering. Non-conforming input (e.g. `javascript:`, quotes) never reaches HTML. */
export const thumbUrlOf = (url: string) => (SAFE_FILE_URL.test(url || '') ? url.replace(/\/full$/, '/thumb') : PHOTO_PLACEHOLDER);
export const attIdOf = (url: string) => /\/files\/([0-9a-f-]{36})\//.exec(url || '')?.[1] ?? null;

export class StorageFullError extends Error {}

export async function storageEstimate(): Promise<{ usage: number; quota: number } | null> {
  try {
    const e = await navigator.storage?.estimate?.();
    return e ? { usage: e.usage ?? 0, quota: e.quota ?? 0 } : null;
  } catch {
    return null;
  }
}

export async function requestPersistence(): Promise<boolean> {
  try {
    if (await navigator.storage?.persisted?.()) return true;
    return (await navigator.storage?.persist?.()) ?? false;
  } catch {
    return false;
  }
}

export interface AddResult { urls: string[]; errors: string[] }

/** Process + store files sequentially (keeps memory low on phones). */
export async function addFiles(db: UserDB, files: File[], policy: ImagePolicy = DEFAULT_POLICY, onProgress?: (done: number, total: number) => void): Promise<AddResult> {
  const urls: string[] = [];
  const errors: string[] = [];
  let i = 0;
  for (const f of files) {
    onProgress?.(i++, files.length);
    try {
      const p = await processImage(f, policy);
      const est = await storageEstimate();
      if (est && est.quota && est.usage + p.blob.size + p.thumb.size > est.quota * 0.97) {
        throw new StorageFullError('Bộ nhớ trình duyệt trên thiết bị đã gần đầy — hãy đồng bộ để giải phóng ảnh đã tải lên.');
      }
      const id = uuid();
      const row: AttRow = {
        id, blob: p.blob, thumb: p.thumb, mime: p.mime, size: p.blob.size, width: p.width, height: p.height, checksum: p.checksum,
        originalName: f.name.slice(0, 200), originalSize: f.size, status: 'pending_upload', attempts: 0, nextAttemptAt: Date.now(), createdAt: Date.now(),
      };
      try {
        await db.attachments.add(row);
      } catch (e) {
        if ((e as { name?: string }).name === 'QuotaExceededError' || (e as { inner?: { name?: string } }).inner?.name === 'QuotaExceededError') {
          throw new StorageFullError('Không đủ dung lượng để lưu ảnh trên thiết bị.');
        }
        throw e;
      }
      urls.push(fullUrl(id));
    } catch (e) {
      if (e instanceof StorageFullError) {
        errors.push(e.message);
        break;
      }
      errors.push(e instanceof ImageProcessError ? e.message : `"${f.name}": không lưu được ảnh`);
    }
  }
  onProgress?.(files.length, files.length);
  return { urls, errors };
}

/** Read a local blob (for viewer / SW fallback). */
export async function localBlob(db: UserDB, id: string, variant: 'full' | 'thumb'): Promise<Blob | null> {
  const a = await db.attachments.get(id);
  if (!a) return null;
  return variant === 'thumb' ? a.thumb : a.blob ?? null;
}
