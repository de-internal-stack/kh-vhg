/**
 * Client-side image pipeline (runs before anything is saved):
 *  validate type/size → decode with EXIF orientation applied → resize (long edge) →
 *  JPEG compression → thumbnail → SHA-256 checksum.
 * Canvas re-encoding drops EXIF/GPS metadata. Small already-optimised JPEGs are kept
 * byte-for-byte (no generational quality loss); the server strips their metadata.
 */
export interface ImagePolicy {
  maxEdge: number;
  quality: number;
  maxInputBytes: number;
  keepOriginal: boolean; // documents / small text / QC evidence: higher quality, no downscale below 4096
}
export const DEFAULT_POLICY: ImagePolicy = { maxEdge: 1920, quality: 0.82, maxInputBytes: 20 * 1024 * 1024, keepOriginal: false };
const THUMB_EDGE = 360;

export interface ProcessedImage {
  blob: Blob;
  thumb: Blob;
  mime: string;
  width: number;
  height: number;
  checksum: string;
}

export class ImageProcessError extends Error {}

const OK_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'];
const EXT_RE = /\.(jpe?g|png|webp|heic|heif)$/i;

async function decode(file: Blob): Promise<{ src: CanvasImageSource; w: number; h: number; close: () => void }> {
  if ('createImageBitmap' in window) {
    try {
      const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
      return { src: bmp, w: bmp.width, h: bmp.height, close: () => bmp.close() };
    } catch { /* fall back to <img> (Safari HEIC, older engines) */ }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    await img.decode();
    return { src: img, w: img.naturalWidth, h: img.naturalHeight, close: () => URL.revokeObjectURL(url) };
  } catch {
    URL.revokeObjectURL(url);
    throw new ImageProcessError('');
  }
}

function canvasToBlob(c: HTMLCanvasElement, type: string, q: number): Promise<Blob> {
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new ImageProcessError('Không nén được ảnh'))), type, q));
}

function draw(src: CanvasImageSource, w: number, h: number, edge: number) {
  const s = Math.min(1, edge / Math.max(w, h));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w * s));
  c.height = Math.max(1, Math.round(h * s));
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#fff'; // flatten transparency for JPEG
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(src, 0, 0, c.width, c.height);
  return c;
}

export async function sha256Hex(b: Blob): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', await b.arrayBuffer());
  return Array.from(new Uint8Array(d), (x) => x.toString(16).padStart(2, '0')).join('');
}

export async function processImage(file: File, policy: ImagePolicy = DEFAULT_POLICY): Promise<ProcessedImage> {
  const type = (file.type || '').toLowerCase();
  if (!OK_TYPES.includes(type) && !EXT_RE.test(file.name)) {
    throw new ImageProcessError(`"${file.name}" không phải ảnh JPG/PNG/WebP/HEIC`);
  }
  if (file.size > policy.maxInputBytes) {
    throw new ImageProcessError(`"${file.name}" lớn hơn ${Math.round(policy.maxInputBytes / 1048576)} MB`);
  }
  let d;
  try {
    d = await decode(file);
  } catch {
    const heic = /heic|heif/i.test(type) || /\.hei[cf]$/i.test(file.name);
    throw new ImageProcessError(heic
      ? `Trình duyệt này không đọc được ảnh HEIC "${file.name}". Hãy dùng Safari trên iPhone, hoặc chọn Cài đặt › Camera › Định dạng › "Tương thích nhất".`
      : `"${file.name}" bị hỏng hoặc không phải ảnh`);
  }
  try {
    const edge = policy.keepOriginal ? 4096 : policy.maxEdge;
    const quality = policy.keepOriginal ? 0.92 : policy.quality;
    let blob: Blob, w: number, h: number;
    const smallJpeg = type === 'image/jpeg' && Math.max(d.w, d.h) <= edge && file.size <= (policy.keepOriginal ? 8 : 1) * 1048576;
    if (smallJpeg) {
      blob = file; // already optimised: avoid re-compression
      w = d.w; h = d.h;
    } else {
      const c = draw(d.src, d.w, d.h, edge);
      blob = await canvasToBlob(c, 'image/jpeg', quality);
      w = c.width; h = c.height;
      c.width = c.height = 0; // release canvas memory early (mobile)
    }
    const tc = draw(d.src, d.w, d.h, THUMB_EDGE);
    const thumb = await canvasToBlob(tc, 'image/jpeg', 0.72);
    tc.width = tc.height = 0;
    return { blob, thumb, mime: blob.type || 'image/jpeg', width: w, height: h, checksum: await sha256Hex(blob) };
  } finally {
    d.close();
  }
}
