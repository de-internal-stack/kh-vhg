import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '../db.js';
import { audit } from '../audit.js';
import type { Config } from '../config.js';
import { ApiError, badRequest } from '../lib/errors.js';
import { burnTime, hashPassword, passwordPolicyError, verifyPassword } from './password.js';
import {
  SESSION_COOKIE, clearSessionCookie, createSession, publicUser, requireUser, revokeSession, setSessionCookie, revokeAllSessions,
} from './session.js';

const loginBody = z.object({ username: z.string().trim().min(1).max(100), password: z.string().min(1).max(200) });

export async function authRoutes(app: FastifyInstance, cfg: Config) {
  app.post('/api/v1/auth/login', {
    config: { rateLimit: { max: cfg.LOGIN_RATE_MAX, timeWindow: '1 minute' } },
    schema: { tags: ['auth'], summary: 'Đăng nhập (đặt cookie phiên HttpOnly)' },
  }, async (req, reply) => {
    const body = loginBody.safeParse(req.body);
    if (!body.success) throw badRequest('Nhập tên đăng nhập và mật khẩu');
    const username = body.data.username.toLowerCase();
    const user = await prisma.user.findUnique({ where: { username } });
    if (!user || !user.active) {
      await burnTime(body.data.password);
      await audit({ action: 'auth.login_failed', detail: { username }, ip: req.ip });
      throw new ApiError(401, 'invalid_credentials', 'Sai tên đăng nhập hoặc mật khẩu');
    }
    if (!(await verifyPassword(body.data.password, user.passwordHash))) {
      await audit({ userId: user.id, action: 'auth.login_failed', ip: req.ip });
      throw new ApiError(401, 'invalid_credentials', 'Sai tên đăng nhập hoặc mật khẩu');
    }
    const { token, expiresAt } = await createSession(user.id, cfg.SESSION_DAYS, req.headers['user-agent']);
    setSessionCookie(reply, token, expiresAt, cfg.COOKIE_SECURE);
    await audit({ userId: user.id, action: 'auth.login', ip: req.ip });
    return {
      user: publicUser({ ...user }),
      offlineSessionDays: cfg.OFFLINE_SESSION_DAYS,
      serverTime: new Date().toISOString(),
    };
  });

  app.post('/api/v1/auth/logout', { schema: { tags: ['auth'] } }, async (req, reply) => {
    const token = req.cookies[SESSION_COOKIE];
    if (token) await revokeSession(token);
    if (req.user) await audit({ userId: req.user.id, action: 'auth.logout', ip: req.ip });
    clearSessionCookie(reply, cfg.COOKIE_SECURE);
    return { ok: true };
  });

  app.get('/api/v1/auth/me', { schema: { tags: ['auth'], summary: 'Kiểm tra phiên & quyền hiện tại' } }, async (req) => {
    const u = requireUser(req);
    return { user: publicUser(u), offlineSessionDays: cfg.OFFLINE_SESSION_DAYS, serverTime: new Date().toISOString() };
  });

  app.post('/api/v1/auth/change-password', {
    config: { rateLimit: { max: 5, timeWindow: '1 minute' } },
    schema: { tags: ['auth'] },
  }, async (req, reply) => {
    const u = requireUser(req);
    const body = z.object({ current: z.string().min(1), next: z.string() }).safeParse(req.body);
    if (!body.success) throw badRequest('Thiếu thông tin');
    const policy = passwordPolicyError(body.data.next);
    if (policy) throw badRequest(policy);
    const row = await prisma.user.findUniqueOrThrow({ where: { id: u.id } });
    if (!(await verifyPassword(body.data.current, row.passwordHash))) throw new ApiError(400, 'invalid_credentials', 'Mật khẩu hiện tại không đúng');
    await prisma.user.update({ where: { id: u.id }, data: { passwordHash: await hashPassword(body.data.next) } });
    await revokeAllSessions(u.id);
    const { token, expiresAt } = await createSession(u.id, cfg.SESSION_DAYS, req.headers['user-agent']);
    setSessionCookie(reply, token, expiresAt, cfg.COOKIE_SECURE);
    await audit({ userId: u.id, action: 'auth.password_changed', ip: req.ip });
    return { ok: true };
  });
}
