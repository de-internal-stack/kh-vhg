import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '../db.js';
import type { Config } from '../config.js';
import type { ObjectStorage } from '../storage/index.js';
import { requireUser, type AuthUser } from '../auth/session.js';
import { ApiError, badRequest, forbidden, notFound } from '../lib/errors.js';
import { audit } from '../audit.js';
import { processImage, ImageError } from './image.js';
import { canUploadRole, canUploadTo, canViewEntity } from './access.js';
import { referencedAttachments } from '../sync/push.js';
import { COLLECTIONS, type Writable } from '../sync/collections.js';

const idParam = z.object({ id: z.string().uuid() });

function serialize(a: { id: string; entityType: string; entityId: string; mimeType: string | null; sizeBytes: number | null; width: number | null; height: number | null; checksum: string | null; caption: string | null; uploadStatus: string; createdAt: Date; uploadedBy: string }) {
  return {
    id: a.id, entityType: a.entityType, entityId: a.entityId, mimeType: a.mimeType, sizeBytes: a.sizeBytes, width: a.width, height: a.height,
    checksum: a.checksum, caption: a.caption, status: a.uploadStatus, createdAt: a.createdAt, uploadedBy: a.uploadedBy,
    url: `/files/${a.id}/full`, thumbUrl: `/files/${a.id}/thumb`,
  };
}

/**
 * An NCR created from a failed checklist item reuses the item's photos (prototype behaviour),
 * so whoever may see that NCR may also see those photos.
 */
async function viaReferencingNcr(user: AuthUser, att: { id: string; entityType: string; entityId: string }): Promise<boolean> {
  // Only an NCR raised from the photo's own inspection may share it (defence in depth: push also
  // refuses foreign photo references, see sync/push.ts assertAttachmentRefs).
  if (att.entityType !== 'inspections') return false;
  const rows = await prisma.$queryRawUnsafe<{ id: string }[]>(
    `SELECT id FROM ncrs WHERE deleted_at IS NULL AND insp_id = $2 AND payload::text LIKE $1 LIMIT 20`, `%/files/${att.id}/%`, att.entityId);
  for (const r of rows) if ((await canViewEntity(user, 'ncrs', r.id)) === 'ok') return true;
  return false;
}

export async function attachmentRoutes(app: FastifyInstance, cfg: Config, storage: ObjectStorage) {
  /**
   * Idempotent upload keyed by the client-generated attachment UUID.
   * Retrying after a lost response returns the stored result instead of creating a duplicate.
   */
  app.put('/api/v1/attachments/:id', {
    bodyLimit: cfg.MAX_UPLOAD_MB * 1024 * 1024 + 64 * 1024,
    config: { rateLimit: { max: 240, timeWindow: '1 minute' } },
    schema: { tags: ['attachments'], summary: 'Tải ảnh lên (multipart: file, entityType, entityId, checksum, caption)', consumes: ['multipart/form-data'] },
  }, async (req, reply) => {
    const user = requireUser(req);
    const { id } = idParam.parse(req.params);
    if (!canUploadRole(user)) throw forbidden();

    const fields: Record<string, string> = {};
    let file: Buffer | null = null;
    let filename: string | undefined;
    for await (const part of req.parts({ limits: { fileSize: cfg.MAX_UPLOAD_MB * 1024 * 1024, files: 1, fields: 10 } })) {
      if (part.type === 'file') {
        file = await part.toBuffer();
        if (part.file.truncated) throw new ApiError(413, 'too_large', `Ảnh vượt quá ${cfg.MAX_UPLOAD_MB} MB`);
        filename = part.filename;
      } else fields[part.fieldname] = String(part.value).slice(0, 500);
    }
    const meta = z.object({
      entityType: z.enum(['inspections', 'ncrs', 'loads', 'capas']),
      entityId: z.string().regex(/^[A-Za-z0-9._-]{1,80}$/),
      checksum: z.string().regex(/^[0-9a-f]{64}$/),
      caption: z.string().max(500).optional(),
    }).safeParse(fields);
    if (!meta.success) throw badRequest('Thiếu thông tin ảnh', meta.error.issues.slice(0, 3));
    if (!file?.length) throw badRequest('Không có tệp');

    const existing = await prisma.attachment.findUnique({ where: { id } });
    if (existing && existing.uploadStatus === 'uploaded') {
      if (existing.entityType !== meta.data.entityType || existing.entityId !== meta.data.entityId) throw new ApiError(409, 'id_conflict', 'Mã ảnh đã được dùng cho bản ghi khác');
      if (existing.uploadedBy !== user.id && user.role !== 'admin') throw forbidden();
      return { attachment: serialize(existing), duplicate: true };
    }

    const access = await canViewEntity(user, meta.data.entityType, meta.data.entityId);
    if (access === 'missing') throw new ApiError(409, 'entity_missing', 'Bản ghi chưa có trên server — sẽ thử lại sau khi đồng bộ');
    if (access === 'denied' || !(await canUploadTo(user, meta.data.entityType, meta.data.entityId))) throw forbidden();
    // Pentest PT-14: per-user daily storage quota (disk is finite; photos are ~0.3–1 MB after client compression).
    const since = new Date(Date.now() - 86400_000);
    const used = await prisma.attachment.aggregate({ where: { uploadedBy: user.id, createdAt: { gt: since } }, _sum: { sizeBytes: true } });
    if ((used._sum.sizeBytes ?? 0) + file.length > cfg.UPLOAD_DAILY_MB * 1024 * 1024) {
      throw new ApiError(429, 'quota_exceeded', `Đã vượt hạn mức tải ảnh trong 24 giờ (${cfg.UPLOAD_DAILY_MB} MB) — liên hệ quản trị`);
    }

    let img;
    try {
      img = await processImage(file, { maxPixels: cfg.MAX_IMAGE_PIXELS, thumbEdge: cfg.THUMB_MAX_EDGE });
    } catch (e) {
      if (e instanceof ImageError) throw new ApiError(422, 'invalid_image', e.message);
      throw e;
    }
    if (img.checksum !== meta.data.checksum) throw new ApiError(422, 'checksum_mismatch', 'Ảnh bị lỗi khi truyền (sai checksum) — sẽ thử lại');

    const d = new Date();
    const prefix = `att/${d.getUTCFullYear()}/${String(d.getUTCMonth() + 1).padStart(2, '0')}/${id}`;
    const ext = img.mainType === 'image/png' ? 'png' : img.mainType === 'image/webp' ? 'webp' : 'jpg';
    const objectKey = `${prefix}.${ext}`;
    const thumbnailKey = `${prefix}_t.jpg`;
    await storage.put(objectKey, img.main, img.mainType);
    await storage.put(thumbnailKey, img.thumb, 'image/jpeg');

    // Is it already referenced by the record (record pushed first)? Otherwise mark unreferenced for GC.
    const def = COLLECTIONS[meta.data.entityType as Writable];
    const rec = await prisma.$queryRawUnsafe<{ payload: unknown }[]>(`SELECT payload FROM "${def.table}" WHERE id=$1`, meta.data.entityId);
    const referenced = rec.length > 0 && referencedAttachments(rec[0].payload).includes(id);

    const data = {
      entityType: meta.data.entityType, entityId: meta.data.entityId, originalFilename: filename?.slice(0, 200), objectKey, thumbnailKey,
      mimeType: img.mainType, sizeBytes: img.main.length, width: img.width, height: img.height, checksum: img.checksum,
      caption: meta.data.caption, uploadedBy: user.id, uploadStatus: 'uploaded', unreferencedAt: referenced ? null : new Date(),
    };
    const saved = existing
      ? await prisma.attachment.update({ where: { id }, data })
      : await prisma.attachment.create({ data: { id, ...data } });
    await audit({ userId: user.id, action: 'attachment.upload', entityType: meta.data.entityType, entityId: meta.data.entityId, detail: { attachmentId: id, size: img.main.length }, ip: req.ip });
    reply.code(201);
    return { attachment: serialize(saved), duplicate: false };
  });

  app.get('/api/v1/attachments/:id', { schema: { tags: ['attachments'], summary: 'Trạng thái/metadata ảnh' } }, async (req) => {
    const user = requireUser(req);
    const { id } = idParam.parse(req.params);
    const a = await prisma.attachment.findUnique({ where: { id } });
    if (!a || a.deletedAt) throw notFound();
    if ((await canViewEntity(user, a.entityType, a.entityId)) !== 'ok') throw notFound();
    return { attachment: serialize(a) };
  });

  /** Authorized file streaming. Same-origin URL so the service worker can cache it for offline. */
  app.get('/files/:id/:variant', { schema: { hide: true } }, async (req, reply) => {
    const user = requireUser(req);
    const p = z.object({ id: z.string().uuid(), variant: z.enum(['full', 'thumb']) }).safeParse(req.params);
    if (!p.success) throw notFound();
    const a = await prisma.attachment.findUnique({ where: { id: p.data.id } });
    // 404 (not 403) for inaccessible files: don't reveal existence.
    if (!a || a.deletedAt || a.uploadStatus !== 'uploaded') throw notFound('Ảnh chưa có trên server');
    if ((await canViewEntity(user, a.entityType, a.entityId)) !== 'ok' && !(await viaReferencingNcr(user, a))) throw notFound('Ảnh chưa có trên server');
    const key = p.data.variant === 'thumb' ? a.thumbnailKey : a.objectKey;
    const obj = key ? await storage.get(key) : null;
    if (!obj) throw new ApiError(503, 'storage_unavailable', 'Không đọc được ảnh từ kho lưu trữ');
    reply.header('Content-Type', obj.contentType);
    reply.header('Content-Length', obj.size);
    reply.header('Cache-Control', 'private, max-age=31536000, immutable');
    reply.header('X-Content-Type-Options', 'nosniff');
    reply.header('Content-Disposition', 'inline');
    return reply.send(obj.body);
  });
}
