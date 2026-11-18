/**
 * Inbound webhook: Base Service → purchase orders.
 *   POST /api/v1/webhooks/base-service/po
 * Auth: shared secret in header `X-Webhook-Token`, `Authorization: Bearer <secret>`,
 *       or query `?token=<secret>` (for senders that cannot set headers).
 * Every delivery is stored verbatim in webhook_events (audit / replay / mapping fixes),
 * then POs are upserted idempotently. Re-delivery of the same event is a no-op.
 */
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { createHash, randomUUID, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { prisma } from '../db.js';
import type { Config } from '../config.js';
import { ApiError } from '../lib/errors.js';
import { requireRole } from '../auth/session.js';
import { audit } from '../audit.js';
import { upsertPurchaseOrder } from '../admin/routes.js';
import { mapPayload, type MappedPo } from './po-mapper.js';

const SOURCE = 'base-service';
export const WEBHOOK_PATH = '/api/v1/webhooks/base-service/po';

function tokenOk(req: FastifyRequest, secret: string): boolean {
  const h = req.headers;
  const q = (req.query as Record<string, string | undefined>) ?? {};
  const given = (h['x-webhook-token'] as string) || (h.authorization?.startsWith('Bearer ') ? h.authorization.slice(7) : '') || q.token || '';
  const a = Buffer.from(String(given)), b = Buffer.from(secret);
  return a.length === b.length && timingSafeEqual(a, b);
}

const SAFE_HEADERS = ['content-type', 'user-agent', 'x-event-id', 'x-request-id', 'x-delivery-id', 'x-base-event', 'x-event-type', 'x-forwarded-for'];

/** Apply mapped POs; fields absent in the payload keep their current value (no accidental wipe). */
async function applyPos(pos: MappedPo[]) {
  const ids: string[] = [];
  for (const p of pos) {
    await prisma.$transaction(async (tx) => {
      const cur = await tx.purchaseOrder.findUnique({ where: { id: p.id }, include: { lines: { orderBy: { no: 'asc' } } } });
      const keep = (v: string, old?: string | null) => (v === 'Chưa rõ' && old ? old : v);
      await upsertPurchaseOrder(tx, p.id, {
        product: p.product === p.id && cur ? cur.product : p.product,
        factory: keep(p.factory, cur?.factory),
        buyer: keep(p.buyer, cur?.buyer),
        etd: p.etd ?? (cur?.etd ? cur.etd.toISOString().slice(0, 10) : null),
        lines: p.lines.length
          ? p.lines
          : (cur?.lines ?? []).map((l) => ({ code: l.code, name: l.name, qty: l.qty, unit: l.unit, attrs: (l.attrs ?? []) as { label: string; value: string }[] })),
        ...(p.customFields ? { customFields: p.customFields } : {}),
        ...(p.sourceUrl !== undefined ? { sourceUrl: p.sourceUrl } : {}),
      });
    });
    ids.push(p.id);
  }
  return ids;
}

export async function webhookRoutes(app: FastifyInstance, cfg: Config) {
  // Accept form-encoded bodies too (some senders post forms); keep JSON as the main format.
  if (!app.hasContentTypeParser('application/x-www-form-urlencoded')) {
    app.addContentTypeParser('application/x-www-form-urlencoded', { parseAs: 'string' }, (_req, body, done) => {
      try {
        const o = Object.fromEntries(new URLSearchParams(String(body)));
        // a form field carrying JSON (e.g. data=<json>) is unwrapped
        for (const k of Object.keys(o)) if (/^[[{]/.test(o[k])) try { (o as Record<string, unknown>)[k] = JSON.parse(o[k]); } catch { /* keep string */ }
        done(null, o);
      } catch (e) {
        done(e as Error, undefined);
      }
    });
  }

  app.post(WEBHOOK_PATH, {
    bodyLimit: 5 * 1024 * 1024,
    config: { rateLimit: { max: 300, timeWindow: '1 minute' } },
    schema: { tags: ['webhooks'], summary: 'Base Service đẩy dữ liệu PO (tạo/cập nhật PO + dòng PO)' },
  }, async (req, reply) => {
    if (!cfg.BASE_WEBHOOK_SECRET) throw new ApiError(503, 'webhook_disabled', 'Webhook chưa được cấu hình (BASE_WEBHOOK_SECRET)');
    if (!tokenOk(req, cfg.BASE_WEBHOOK_SECRET)) throw new ApiError(401, 'invalid_token', 'Sai token webhook');

    const body = req.body ?? null;
    const raw = typeof body === 'string' ? body : JSON.stringify(body);
    const eventKey = String(req.headers['x-event-id'] ?? req.headers['x-delivery-id'] ?? '') || createHash('sha256').update(raw).digest('hex');
    const dup = await prisma.webhookEvent.findUnique({ where: { source_eventKey: { source: SOURCE, eventKey } } });
    if (dup && dup.status !== 'failed') return { ok: true, duplicate: true, eventId: dup.id, status: dup.status, pos: dup.poIds };

    const headers = Object.fromEntries(SAFE_HEADERS.filter((k) => req.headers[k]).map((k) => [k, String(req.headers[k])]));
    const id = dup?.id ?? randomUUID();
    const isJson = typeof body === 'object' && body !== null;
    const data = { source: SOURCE, eventKey, contentType: req.headers['content-type'] ?? null, headers, payload: isJson ? (body as object) : undefined, rawBody: isJson ? null : String(body).slice(0, 1_000_000), status: 'received' };
    if (dup) await prisma.webhookEvent.update({ where: { id }, data });
    else await prisma.webhookEvent.create({ data: { id, ...data } });

    try {
      const { pos, problems } = mapPayload(body);
      const ids = await applyPos(pos);
      const status = !ids.length ? 'ignored' : problems.length ? 'partial' : 'processed';
      await prisma.webhookEvent.update({ where: { id }, data: { status, poIds: ids, error: problems.join('\n').slice(0, 4000) || null, processedAt: new Date() } });
      await audit({ action: 'webhook.base_po', entityType: 'pos', entityId: ids.join(',').slice(0, 200), detail: { eventId: id, status, count: ids.length, problems: problems.slice(0, 10) }, ip: req.ip });
      if (!ids.length) reply.code(202); // stored for review; nothing mappable
      return { ok: true, eventId: id, status, pos: ids, problems };
    } catch (e) {
      await prisma.webhookEvent.update({ where: { id }, data: { status: 'failed', error: String((e as Error).message).slice(0, 4000), processedAt: new Date() } });
      req.log.error({ err: e, eventId: id }, 'webhook processing failed');
      throw new ApiError(500, 'webhook_failed', 'Lưu được dữ liệu nhưng xử lý PO lỗi — sẽ xử lý lại khi gửi lại');
    }
  });

  /** Admin: inspect recent deliveries (raw payload) to verify/adjust the mapping. */
  app.get('/api/v1/admin/webhook-events', { schema: { tags: ['webhooks'] } }, async (req) => {
    requireRole(req, 'admin');
    const q = z.object({ limit: z.coerce.number().int().min(1).max(200).default(50) }).parse(req.query);
    const rows = await prisma.webhookEvent.findMany({ orderBy: { receivedAt: 'desc' }, take: q.limit });
    return { events: rows };
  });

  /** Admin: re-run the mapping for a stored delivery (after the mapper was adjusted). */
  app.post('/api/v1/admin/webhook-events/:id/replay', { schema: { tags: ['webhooks'] } }, async (req) => {
    const u = requireRole(req, 'admin');
    const { id } = z.object({ id: z.string().uuid() }).parse(req.params);
    const ev = await prisma.webhookEvent.findUnique({ where: { id } });
    if (!ev) throw new ApiError(404, 'not_found', 'Không tìm thấy');
    const { pos, problems } = mapPayload(ev.payload ?? ev.rawBody);
    const ids = await applyPos(pos);
    const status = !ids.length ? 'ignored' : problems.length ? 'partial' : 'processed';
    await prisma.webhookEvent.update({ where: { id }, data: { status, poIds: ids, error: problems.join('\n') || null, processedAt: new Date() } });
    await audit({ userId: u.id, action: 'webhook.replay', detail: { eventId: id, status, pos: ids }, ip: req.ip });
    return { status, pos: ids, problems };
  });
}
