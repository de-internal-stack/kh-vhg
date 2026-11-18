import { createHash } from 'node:crypto';
import sharp, { type Metadata } from 'sharp';

export const ALLOWED_FORMATS: Record<string, string> = { jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };

export interface ProcessedImage {
  main: Buffer;
  mainType: string;
  thumb: Buffer;
  width: number;
  height: number;
  checksum: string; // sha256 of the bytes the client sent
}

export class ImageError extends Error {}

/**
 * Validate the actual file content (magic bytes via libvips decoding — never trust
 * extension/MIME from the client), cap decoded pixel count (decompression bombs),
 * apply EXIF orientation and strip all metadata (EXIF/GPS) from the stored image,
 * and build a thumbnail.
 *
 * The client already resized/compressed the photo; the server re-encodes only when
 * needed to strip metadata, preserving quality (q=90) to avoid generational loss.
 */
export async function processImage(buf: Buffer, opts: { maxPixels: number; thumbEdge: number }): Promise<ProcessedImage> {
  const checksum = createHash('sha256').update(buf).digest('hex');
  let meta: Metadata;
  try {
    meta = await sharp(buf, { limitInputPixels: opts.maxPixels, failOn: 'error' }).metadata();
  } catch {
    throw new ImageError('Tệp không phải ảnh hợp lệ hoặc đã hỏng');
  }
  const fmt = meta.format ?? '';
  if (!ALLOWED_FORMATS[fmt]) throw new ImageError(`Định dạng "${fmt || 'không rõ'}" không được hỗ trợ (chỉ JPEG, PNG, WebP)`);
  if (!meta.width || !meta.height) throw new ImageError('Không đọc được kích thước ảnh');
  if (meta.width * meta.height > opts.maxPixels) throw new ImageError('Ảnh quá lớn (số điểm ảnh vượt giới hạn)');

  const base = () => sharp(buf, { limitInputPixels: opts.maxPixels }).rotate(); // rotate() = apply EXIF orientation
  const needsReencode = !!(meta.exif || meta.icc || meta.xmp || meta.iptc || (meta.orientation && meta.orientation !== 1));
  let main = buf;
  let mainType = ALLOWED_FORMATS[fmt];
  if (needsReencode) {
    const p = base();
    if (fmt === 'png') main = await p.png().toBuffer();
    else if (fmt === 'webp') main = await p.webp({ quality: 90 }).toBuffer();
    else main = await p.jpeg({ quality: 90, mozjpeg: true }).toBuffer();
  }
  const out = await sharp(main).metadata();
  const thumb = await base()
    .resize({ width: opts.thumbEdge, height: opts.thumbEdge, fit: 'inside', withoutEnlargement: true })
    .jpeg({ quality: 72 })
    .toBuffer();
  return { main, mainType, thumb, width: out.width ?? meta.width, height: out.height ?? meta.height, checksum };
}
