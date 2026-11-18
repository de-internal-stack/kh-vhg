import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '../db.js';
import { audit } from '../audit.js';
import type { Config } from '../config.js';
import { ApiError, badRequest } from '../lib/errors.js';
import { burnTime, hashPassword, lockDurationMs, passwordPolicyError, verifyPassword } from './password.js';
import {
  SESSION_COOKIE, clearSessionCookie, createSession, listSessions, publicUser, requireUser, revokeSession, setSessionCookie, revokeAllSessions,
} from './session.js';

const LOGIN_FAILED = 'Sai tên đăng nhập hoặc mật khẩu. Sau 5 lần sai, đăng nhập bị tạm khoá — thử lại sau ít phút hoặc nhờ quản trị đặt lại mật khẩu.';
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
    // One identical answer for unknown, inactive, wrong-password and locked accounts:
    // a locked account must not reveal that the username exists.
    const fail = () => new ApiError(401, 'invalid_credentials', LOGIN_FAILED);
    if (!user || !user.active) {
      await burnTime(body.data.password);
      await audit({ action: 'auth.login_failed', detail: { username }, ip: req.ip });
      throw fail();
    }
    // Per-account lockout (VULN-09): while locked the password is not even checked.
    if (user.lockedUntil && user.lockedUntil > new Date()) {
      await burnTime(body.data.password);
      await audit({ userId: user.id, action: 'auth.login_locked', ip: req.ip });
      throw fail();
    }
    if (!(await verifyPassword(body.data.password, user.passwordHash))) {
      // Atomic increment: parallel guesses cannot all read the same counter.
      const { failedLogins: failed } = await prisma.user.update({ where: { id: user.id }, data: { failedLogins: { increment: 1 } }, select: { failedLogins: true } });
      const lockMs = lockDurationMs(failed);
      if (lockMs) await prisma.user.update({ where: { id: user.id }, data: { lockedUntil: new Date(Date.now() + lockMs) } });
      await audit({ userId: user.id, action: lockMs ? 'auth.account_locked' : 'auth.login_failed', detail: { failed, ...(lockMs ? { lockMinutes: lockMs / 60_000 } : {}) }, ip: req.ip });
      throw fail();
    }
    if (user.failedLogins || user.lockedUntil) await prisma.user.update({ where: { id: user.id }, data: { failedLogins: 0, lockedUntil: null } });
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
    const policy = passwordPolicyError(body.data.next, u.username);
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

  /** My active sessions (devices) — VULN-16. */
  app.get('/api/v1/auth/sessions', { schema: { tags: ['auth'] } }, async (req) => {
    const u = requireUser(req);
    const rows = await listSessions(u.id);
    return { sessions: rows.map((s) => ({ ...s, current: s.id === u.sessionId })) };
  });

  /** Sign out every other device (e.g. after losing a phone). */
  app.post('/api/v1/auth/sessions/revoke-others', { schema: { tags: ['auth'] } }, async (req) => {
    const u = requireUser(req);
    const r = await prisma.session.updateMany({ where: { userId: u.id, revokedAt: null, NOT: { id: u.sessionId ?? '' } }, data: { revokedAt: new Date() } });
    await audit({ userId: u.id, action: 'auth.sessions_revoked', detail: { scope: 'others', count: r.count }, ip: req.ip });
    return { revoked: r.count };
  });
}
