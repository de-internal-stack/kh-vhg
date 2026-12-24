// Media Service. Thay lớp này bằng S3/GCS khi chạy nhiều máy chủ; phần còn lại chỉ dùng put/get.
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname, resolve, sep } from 'node:path';
import { randomBytes } from 'node:crypto';
import { ROOT } from './db.ts';
const base = resolve(ROOT, process.env.MEDIA_DIR ?? '.data/media');
const at = (key: string) => { const p = resolve(base, key); if (!p.startsWith(base + sep)) throw new Error('Đường dẫn không hợp lệ'); return p; };
export const media = {
  async put(key: string, buf: Buffer) { const p = at(key); await mkdir(dirname(p), { recursive: true }); const t = `${p}.${randomBytes(4).toString('hex')}.tmp`; await writeFile(t, buf); await rename(t, p); },
  get: (key: string) => readFile(at(key)),
};
export function sniff(b: Buffer): 'image/jpeg' | 'image/png' | 'image/webp' | null {
  if (b.length > 12 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.length > 12 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (b.length > 12 && b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') return 'image/webp';
  return null;
}
