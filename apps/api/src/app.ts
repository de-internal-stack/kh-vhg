import Fastify from 'fastify';
import cookie from '@fastify/cookie'; import helmet from '@fastify/helmet'; import compress from '@fastify/compress'; import fstatic from '@fastify/static';
import { existsSync } from 'node:fs'; import { resolve } from 'node:path';
import { pool, ROOT } from './db.ts';
import { HttpError } from './lib.ts';
import { closeBrowser } from './render.ts';
import auth from './routes/auth.ts'; import master from './routes/master.ts'; import templates from './routes/templates.ts'; import inspections from './routes/inspections.ts'; import quality from './routes/quality.ts'; import insights from './routes/insights.ts';

const PG: Record<string, [number, string]> = { '23505': [409, 'Dữ liệu bị trùng mã'], '23503': [409, 'Dữ liệu đang được sử dụng hoặc không tồn tại'], '23514': [400, 'Dữ liệu không hợp lệ'], '22P02': [400, 'Dữ liệu không hợp lệ'], '22007': [400, 'Ngày không hợp lệ'] };
export async function buildApp(opts: any = {}) {
  const app = Fastify({ bodyLimit: 8 * 1024 * 1024, trustProxy: process.env.TRUST_PROXY === '1', ...opts });
  await app.register(cookie); await app.register(compress, { threshold: 1024 });
  await app.register(helmet, { contentSecurityPolicy: { directives: { defaultSrc: ["'self'"], imgSrc: ["'self'", 'data:', 'blob:'], styleSrc: ["'self'", "'unsafe-inline'"], fontSrc: ["'self'", 'data:'], scriptSrc: ["'self'"], connectSrc: ["'self'"], frameSrc: ["'self'", 'blob:'], workerSrc: ["'self'"], objectSrc: ["'none'"], frameAncestors: ["'self'"], upgradeInsecureRequests: null } }, strictTransportSecurity: process.env.COOKIE_SECURE === '1' ? undefined : false });
  app.addContentTypeParser(['image/jpeg', 'image/png', 'image/webp'], { parseAs: 'buffer', bodyLimit: 12 * 1024 * 1024 }, (_r, b, done) => done(null, b));
  // Chống CSRF: cookie SameSite=Strict và header tự đặt mà form chéo trang không gửi được.
  app.addHook('onRequest', async (req, reply) => {
    if (!req.url.startsWith('/api')) return; reply.header('cache-control', 'no-store');
    if (!['GET', 'HEAD'].includes(req.method) && req.headers['x-vhg'] !== '1') throw new HttpError(403, 'Yêu cầu không hợp lệ');
  });
  app.setErrorHandler((e: any, req, reply) => {
    if (e instanceof HttpError) return reply.status(e.status).send({ error: e.message, ...e.extra });
    if (e.code === '23001' || e.code === 'P0001') return reply.status(409).send({ error: e.message });
    if (PG[e.code]) return reply.status(PG[e.code][0]).send({ error: PG[e.code][1] });
    if (e.statusCode && e.statusCode < 500) return reply.status(e.statusCode).send({ error: e.statusCode === 413 ? 'Tệp hoặc dữ liệu quá lớn' : 'Yêu cầu không hợp lệ' });
    req.log.error(e); return reply.status(500).send({ error: 'Lỗi hệ thống, vui lòng thử lại' });
  });
  app.get('/api/health', async () => { await pool.query('select 1'); return { ok: true }; });
  for (const r of [auth, master, templates, inspections, quality, insights]) r(app as any);
  const dist = resolve(ROOT, 'apps/web/dist');
  if (existsSync(dist)) {
    await app.register(fstatic, { root: dist, setHeaders: (reply: any, p: string) => { reply.header('cache-control', /[\\/]assets[\\/]/.test(p) ? 'public, max-age=31536000, immutable' : 'no-cache'); } });
    app.setNotFoundHandler((req, reply) => (req.method === 'GET' && !req.url.startsWith('/api') && !/\.\w+(\?|$)/.test(req.url) ? reply.sendFile('index.html') : reply.status(404).send({ error: 'Không tìm thấy' })));
  }
  app.addHook('onClose', async () => { await closeBrowser(); });
  return app;
}
