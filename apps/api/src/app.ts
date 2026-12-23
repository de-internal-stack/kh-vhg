import Fastify, { type FastifyInstance } from 'fastify';
import cookie from '@fastify/cookie';
import helmet from '@fastify/helmet';
import multipart from '@fastify/multipart';
import rateLimit from '@fastify/rate-limit';
import swagger from '@fastify/swagger';
import swaggerUi from '@fastify/swagger-ui';
import type { Config } from './config.js';
import { prisma } from './db.js';
import { requestContext, setAlertSink } from './audit.js';
import { ApiError } from './lib/errors.js';
import { SESSION_COOKIE, requireRole, resolveSession } from './auth/session.js';
import { authRoutes, mfaSetupRequired } from './auth/routes.js';
import { syncRoutes } from './sync/routes.js';
import { attachmentRoutes } from './attachments/routes.js';
import { adminRoutes } from './admin/routes.js';
import { webhookRoutes, WEBHOOK_PATH } from './webhooks/routes.js';
import type { ObjectStorage } from './storage/index.js';

/** Reachable before a required 2FA enrolment is completed. */
const MFA_SETUP_ALLOWED = ['/api/v1/auth/me', '/api/v1/auth/logout', '/api/v1/auth/mfa/setup', '/api/v1/auth/mfa/enable', '/api/health'];

const MUTATING = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export async function buildApp(cfg: Config, storage: ObjectStorage): Promise<FastifyInstance> {
  const allowedOrigins = new Set([cfg.APP_ORIGIN, ...cfg.APP_EXTRA_ORIGINS.split(',').map((s) => s.trim().replace(/[/]+$/, '')).filter(Boolean)]);
  const app = Fastify({
    logger: cfg.NODE_ENV === 'test' ? false : {
      level: cfg.LOG_LEVEL,
      redact: ['req.headers.cookie', 'req.headers.authorization', 'res.headers["set-cookie"]'],
      serializers: {
        // Never log secrets passed in a query string (e.g. a misconfigured webhook sender using ?token=).
        req: (req: { method: string; url: string; hostname?: string; ip?: string }) => ({
          method: req.method, url: req.url.replace(/([?&](?:token|secret|key|signature|password)=)[^&]*/gi, '$1[REDACTED]'), hostname: req.hostname, remoteAddress: req.ip,
        }),
      },
    },
    trustProxy: cfg.TRUST_PROXY,
    bodyLimit: 1024 * 1024,
    genReqId: () => crypto.randomUUID(),
  });

  await app.register(helmet, {
    contentSecurityPolicy: false, // CSP is set by the reverse proxy for the SPA; API returns JSON only
    crossOriginResourcePolicy: { policy: 'same-origin' },
  });
  await app.register(cookie);
  await app.register(multipart, { limits: { fileSize: cfg.MAX_UPLOAD_MB * 1024 * 1024, files: 1 } });
  await app.register(rateLimit, { global: true, max: 600, timeWindow: '1 minute' });
  await app.register(swagger, {
    openapi: {
      info: { title: 'VHG QC API', version: '1.0.0', description: 'REST API v1 — auth, offline sync (push/pull), attachments, admin.' },
      components: { securitySchemes: { cookieAuth: { type: 'apiKey', in: 'cookie', name: SESSION_COOKIE } } },
      security: [{ cookieAuth: [] }],
    },
  });
  // API docs reveal the full attack surface: never served in production unless explicitly enabled.
  if (cfg.NODE_ENV !== 'production' || cfg.API_DOCS) await app.register(swaggerUi, { routePrefix: '/api/docs' });

  // ── auth context + CSRF guard ──
  setAlertSink((alert) => app.log.warn({ securityAlert: alert }, 'security alert'));

  app.addHook('onRequest', async (req) => {
    // Every audit row written while handling this request carries its id (VULN-15).
    requestContext.enterWith({ requestId: req.id, ip: req.ip });
    // Server-to-server webhooks authenticate with their own secret token (no browser, no cookie).
    if (MUTATING.has(req.method) && req.url.startsWith('/api/') && !req.url.startsWith(WEBHOOK_PATH)) {
      // Cookie auth + SameSite=Lax, plus: a custom header (forces CORS preflight, which we never allow
      // cross-origin) and an Origin check when the browser sends one.
      if (req.headers['x-requested-with'] !== 'vhg-qc') throw new ApiError(403, 'csrf', 'Yêu cầu không hợp lệ (CSRF)');
      const origin = req.headers.origin;
      if (origin && !allowedOrigins.has(origin) && cfg.NODE_ENV === 'production') throw new ApiError(403, 'csrf', 'Origin không hợp lệ');
    }
    const token = req.cookies[SESSION_COOKIE];
    if (token) req.user = (await resolveSession(token, cfg.SESSION_DAYS, cfg.SESSION_MAX_DAYS)) ?? undefined;
    // Roles that require 2FA can only reach the enrolment endpoints until they have enrolled.
    if (req.user && mfaSetupRequired(cfg, req.user) && (req.url.startsWith('/api/') || req.url.startsWith('/files/'))
      && !MFA_SETUP_ALLOWED.some((p) => req.url.split('?')[0] === p)) {
      throw new ApiError(403, 'mfa_setup_required', 'Vai trò của bạn bắt buộc bật xác thực 2 lớp trước khi tiếp tục');
    }
  });

  app.setErrorHandler((err, req, reply) => {
    if (err instanceof ApiError) {
      return reply.code(err.status).send({ error: { code: err.code, message: err.message, details: err.details } });
    }
    const e = err as { statusCode?: number; code?: string; message: string; validation?: unknown };
    if (e.statusCode === 429) return reply.code(429).send({ error: { code: 'rate_limited', message: 'Quá nhiều yêu cầu, vui lòng thử lại sau' } });
    if (e.statusCode === 413 || e.code === 'FST_REQ_FILE_TOO_LARGE') return reply.code(413).send({ error: { code: 'too_large', message: 'Dữ liệu quá lớn' } });
    if (e.statusCode && e.statusCode < 500) return reply.code(e.statusCode).send({ error: { code: e.code ?? 'bad_request', message: e.message } });
    if ((err as { name?: string }).name === 'ZodError') return reply.code(400).send({ error: { code: 'bad_request', message: 'Tham số không hợp lệ' } });
    req.log.error({ err }, 'unhandled error');
    return reply.code(500).send({ error: { code: 'internal', message: 'Lỗi máy chủ, vui lòng thử lại', requestId: req.id } });
  });

  /** Admin: infrastructure status (the public /api/health no longer exposes it in production). */
  app.get('/api/v1/admin/system', { schema: { tags: ['admin'] } }, async (req) => {
    requireRole(req, 'admin');
    let db = false;
    try {
      await prisma.$queryRaw`SELECT 1`;
      db = true;
    } catch { /* reported below */ }
    const st = await storage.ping();
    return { status: db && st ? 'ok' : 'degraded', db, storage: st, storageDriver: storage.driver, mfaAvailable: !!cfg.MFA_KEY, mfaRequiredRoles: cfg.MFA_REQUIRED_ROLES, time: new Date().toISOString() };
  });

  app.get('/api/health', { schema: { tags: ['system'] } }, async (req, reply) => {
    let db = false;
    try {
      await prisma.$queryRaw`SELECT 1`;
      db = true;
    } catch { /* reported below */ }
    const st = await storage.ping();
    const ok = db && st;
    reply.code(ok ? 200 : 503);
    // Infrastructure details only for the in-container healthcheck or outside production. Pentest PT-11: behind a
    // reverse proxy on the same host every request arrives on loopback, so the client address resolved through
    // the trusted proxy (req.ip) must be loopback as well — not just the socket.
    const LOOPBACK = ['127.0.0.1', '::1', '::ffff:127.0.0.1'];
    const local = LOOPBACK.includes(req.socket.remoteAddress ?? '') && LOOPBACK.includes(req.ip);
    if (cfg.NODE_ENV === 'production' && !local) return { status: ok ? 'ok' : 'degraded' };
    return { status: ok ? 'ok' : 'degraded', db, storage: st, storageDriver: storage.driver, time: new Date().toISOString() };
  });

  await authRoutes(app, cfg);
  await syncRoutes(app);
  await attachmentRoutes(app, cfg, storage);
  await adminRoutes(app);
  await webhookRoutes(app, cfg);
  return app;
}
