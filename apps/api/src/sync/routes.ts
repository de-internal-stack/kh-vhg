import type { FastifyInstance, FastifyRequest } from 'fastify';
import { createHash } from 'node:crypto';
import { SESSION_COOKIE } from '../auth/session.js';
import { z } from 'zod';
import { prisma } from '../db.js';
import { requireUser } from '../auth/session.js';
import { badRequest, forbidden, notFound } from '../lib/errors.js';
import { applyMutations, mutationSchema } from './push.js';
import { pullChanges } from './pull.js';
import { audit } from '../audit.js';

/**
 * Per-session rate limit for the heavy sync endpoints (P3, API4:2023 resource consumption): one user
 * (or one stolen cookie) cannot flood the database, independently of the per-IP global limit.
 * The rate-limit hook runs before authentication, so the key is a hash of the session cookie.
 */
const perSession = (req: FastifyRequest) => {
  const sid = req.cookies?.[SESSION_COOKIE];
  return sid ? 'sid:' + createHash('sha256').update(sid).digest('hex').slice(0, 32) : 'ip:' + req.ip;
};
export const PUSH_RATE = { max: 60, timeWindow: '1 minute', keyGenerator: perSession };
export const PULL_RATE = { max: 120, timeWindow: '1 minute', keyGenerator: perSession };

export async function syncRoutes(app: FastifyInstance) {
  app.post('/api/v1/sync/push', {
    bodyLimit: 8 * 1024 * 1024,
    config: { rateLimit: PUSH_RATE },
    schema: { tags: ['sync'], summary: 'Đẩy các thay đổi local lên server (idempotent theo mutationId)' },
  }, async (req) => {
    const user = requireUser(req);
    const body = z.object({ mutations: z.array(mutationSchema).max(200) }).safeParse(req.body);
    if (!body.success) throw badRequest('Dữ liệu đồng bộ không hợp lệ', body.error.issues.slice(0, 5));
    const results = await applyMutations(user, body.data.mutations, req.ip);
    return { results, serverTime: new Date().toISOString() };
  });

  app.get('/api/v1/sync/pull', {
    config: { rateLimit: PULL_RATE },
    schema: { tags: ['sync'], summary: 'Lấy thay đổi từ server sau cursor (phân trang)' },
  }, async (req) => {
    const user = requireUser(req);
    const q = z.object({
      cursor: z.string().regex(/^\d{1,19}$/).default('0'),
      limit: z.coerce.number().int().min(1).max(1000).default(500),
    }).safeParse(req.query);
    if (!q.success) throw badRequest('Tham số không hợp lệ');
    return pullChanges(user, BigInt(q.data.cursor), q.data.limit);
  });

  app.get('/api/v1/sync/conflicts', { schema: { tags: ['sync'] } }, async (req) => {
    const user = requireUser(req);
    const isOps = user.role === 'admin' || user.role === 'lead';
    const rows = await prisma.syncConflict.findMany({
      where: { resolvedAt: null, ...(isOps ? {} : { userId: user.id }) },
      orderBy: { createdAt: 'desc' }, take: 200,
    });
    return { conflicts: rows };
  });

  /** Record how a conflict was resolved (the actual data change is a normal push mutation). */
  app.post('/api/v1/sync/conflicts/:id/resolve', { schema: { tags: ['sync'] } }, async (req) => {
    const user = requireUser(req);
    const { id } = z.object({ id: z.string().uuid() }).parse(req.params);
    const { resolution } = z.object({ resolution: z.enum(['keep_local', 'keep_server', 'merged']) }).parse(req.body);
    const c = await prisma.syncConflict.findUnique({ where: { id } });
    if (!c) throw notFound();
    if (c.userId !== user.id && user.role !== 'admin' && user.role !== 'lead') throw forbidden();
    await prisma.syncConflict.update({ where: { id }, data: { resolvedAt: new Date(), resolution } });
    await audit({ userId: user.id, action: 'sync.conflict_resolved', entityType: c.collection, entityId: c.entityId, detail: { resolution, conflictId: id }, ip: req.ip });
    return { ok: true };
  });
}
