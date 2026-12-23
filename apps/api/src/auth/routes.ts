import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { createHash, randomBytes } from 'node:crypto';
import { z } from 'zod';
import { prisma } from '../db.js';
import { audit } from '../audit.js';
import type { Config } from '../config.js';
import { ApiError, badRequest } from '../lib/errors.js';
import { burnTime, hashPassword, lockDurationMs, passwordPolicyError, verifyPassword } from './password.js';
import {
  SESSION_COOKIE, clearSessionCookie, createSession, listSessions, publicUser, requireUser, revokeSession, setSessionCookie, revokeAllSessions,
} from './session.js';
import { base32Encode, decryptSecret, encryptSecret, hashRecovery, newRecoveryCodes, newTotpSecret, otpauthUrl, verifyTotp } from './totp.js';

const LOGIN_FAILED = 'Sai tên đăng nhập hoặc mật khẩu. Sau 5 lần sai, đăng nhập bị tạm khoá — thử lại sau ít phút hoặc nhờ quản trị đặt lại mật khẩu.';
/** Must this user enrol in 2FA before using the app? */
export const mfaSetupRequired = (cfg: Config, u: { role: string; mfaEnabled: boolean }) => cfg.MFA_REQUIRED_ROLES.includes(u.role) && !u.mfaEnabled;

// Pending second-factor challenges (password already verified). In memory: single API instance;
// a restart only means the user re-enters the password. 5 minutes, 5 attempts, one use.
const MFA_TTL_MS = 5 * 60_000;
const MAX_MFA_ATTEMPTS = 5;
type Challenge = { userId: string; exp: number; attempts: number };
const challenges = new Map<string, Challenge>();
const chKey = (t: string) => createHash('sha256').update(t).digest('hex');
function newChallenge(userId: string) {
  const now = Date.now();
  for (const [k, c] of challenges) if (c.exp < now) challenges.delete(k);
  const token = randomBytes(32).toString('base64url');
  challenges.set(chKey(token), { userId, exp: now + MFA_TTL_MS, attempts: 0 });
  return token;
}
function takeChallenge(token: string): Challenge | null {
  const k = chKey(token);
  const c = challenges.get(k);
  challenges.delete(k);
  return c && c.exp > Date.now() ? c : null;
}
const putBack = (token: string, c: Challenge) => challenges.set(chKey(token), c);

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
      await recordFailure(user, 'auth.login_failed', req.ip);
      throw fail();
    }
    // Two-factor: the password alone never yields a session for an enrolled account.
    if (user.mfaEnabled) {
      await audit({ userId: user.id, action: 'auth.mfa_challenge', ip: req.ip });
      return { mfaRequired: true, mfaToken: newChallenge(user.id) };
    }
    if (user.failedLogins || user.lockedUntil) await prisma.user.update({ where: { id: user.id }, data: { failedLogins: 0, lockedUntil: null } });
    return finishLogin(req, reply, user.id);
  });

  /** Second step: TOTP code (or a one-time recovery code) for the challenge issued by /login. */
  app.post('/api/v1/auth/login/mfa', {
    config: { rateLimit: { max: cfg.LOGIN_RATE_MAX, timeWindow: '1 minute' } },
    schema: { tags: ['auth'], summary: 'Đăng nhập bước 2: mã xác thực 2 lớp' },
  }, async (req, reply) => {
    const b = z.object({ mfaToken: z.string().min(10).max(100), code: z.string().trim().min(6).max(20) }).safeParse(req.body);
    if (!b.success) throw badRequest('Nhập mã xác thực');
    const ch = takeChallenge(b.data.mfaToken);
    if (!ch) throw new ApiError(401, 'mfa_expired', 'Phiên xác thực đã hết hạn — đăng nhập lại');
    const user = await prisma.user.findUnique({ where: { id: ch.userId } });
    if (!user || !user.active || !user.mfaEnabled || !user.mfaSecret) throw new ApiError(401, 'mfa_expired', 'Phiên xác thực đã hết hạn — đăng nhập lại');
    const ok = await checkSecondFactor(user, b.data.code);
    if (!ok) {
      ch.attempts++;
      if (ch.attempts < MAX_MFA_ATTEMPTS) putBack(b.data.mfaToken, ch);
      // wrong codes count towards the account lockout as well
      await recordFailure(user, 'auth.mfa_failed', req.ip);
      throw new ApiError(401, 'mfa_invalid', 'Mã xác thực không đúng');
    }
    await prisma.user.update({ where: { id: user.id }, data: { failedLogins: 0, lockedUntil: null } });
    await audit({ userId: user.id, action: 'auth.mfa_ok', detail: { method: ok }, ip: req.ip });
    return finishLogin(req, reply, user.id);
  });

  /**
   * Count a failed credential check (password, 2FA code, current password on change). Returns true when
   * the account is now locked. Pentest PT-04: once a lock has expired the counter starts from zero again,
   * so a single wrong guess every 15 minutes can no longer keep an account locked forever.
   */
  async function recordFailure(u: { id: string; lockedUntil: Date | null }, action: string, ip: string): Promise<boolean> {
    if (u.lockedUntil && u.lockedUntil <= new Date()) {
      // Compare-and-set on the old lock: parallel requests reset it once.
      await prisma.user.updateMany({ where: { id: u.id, lockedUntil: u.lockedUntil }, data: { failedLogins: 0, lockedUntil: null } });
    }
    // Atomic increment: parallel guesses cannot all read the same counter.
    const { failedLogins: failed } = await prisma.user.update({ where: { id: u.id }, data: { failedLogins: { increment: 1 } }, select: { failedLogins: true } });
    const lockMs = lockDurationMs(failed);
    if (lockMs) await prisma.user.update({ where: { id: u.id }, data: { lockedUntil: new Date(Date.now() + lockMs) } });
    await audit({ userId: u.id, action: lockMs ? 'auth.account_locked' : action, detail: { failed, ...(lockMs ? { lockMinutes: lockMs / 60_000 } : {}) }, ip });
    return lockMs > 0;
  }

  async function finishLogin(req: FastifyRequest, reply: FastifyReply, userId: string) {
    const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
    const { token, expiresAt } = await createSession(user.id, cfg.SESSION_DAYS, req.headers['user-agent']);
    setSessionCookie(reply, token, expiresAt, cfg.COOKIE_SECURE);
    await audit({ userId: user.id, action: 'auth.login', ip: req.ip });
    return {
      user: { ...publicUser({ ...user }), mfaSetupRequired: mfaSetupRequired(cfg, user) },
      offlineSessionDays: cfg.OFFLINE_SESSION_DAYS,
      serverTime: new Date().toISOString(),
    };
  }

  /** TOTP (step not reused) or an unused recovery code (consumed). Returns the method or null. */
  async function checkSecondFactor(user: { id: string; mfaSecret: string | null; mfaLastStep: bigint | null; mfaRecovery: string[] }, code: string) {
    const digits = code.replace(/\s/g, '');
    if (/^\d{6}$/.test(digits)) {
      const step = verifyTotp(decryptSecret(user.mfaSecret!, cfg.MFA_KEY), digits, user.mfaLastStep === null ? null : Number(user.mfaLastStep));
      if (step === null) return null;
      // compare-and-set: two parallel requests with the same code cannot both succeed
      const r = await prisma.user.updateMany({ where: { id: user.id, OR: [{ mfaLastStep: null }, { mfaLastStep: { lt: BigInt(step) } }] }, data: { mfaLastStep: BigInt(step) } });
      return r.count === 1 ? 'totp' : null;
    }
    const h = hashRecovery(code);
    if (!user.mfaRecovery.includes(h)) return null;
    await prisma.user.update({ where: { id: user.id }, data: { mfaRecovery: user.mfaRecovery.filter((x) => x !== h) } });
    return 'recovery';
  }

  // ── enrolment ──
  const mfaAvailable = () => {
    if (!cfg.MFA_KEY) throw new ApiError(503, 'mfa_unavailable', 'Máy chủ chưa cấu hình xác thực 2 lớp (MFA_KEY)');
  };

  /** Start enrolment: a fresh secret (not active until confirmed with a code). */
  app.post('/api/v1/auth/mfa/setup', { schema: { tags: ['auth'] } }, async (req) => {
    mfaAvailable();
    const u = requireUser(req);
    if (u.mfaEnabled) throw badRequest('Xác thực 2 lớp đã bật');
    const secret = newTotpSecret();
    await prisma.user.update({ where: { id: u.id }, data: { mfaSecret: encryptSecret(secret, cfg.MFA_KEY), mfaLastStep: null } });
    await audit({ userId: u.id, action: 'auth.mfa_setup_started', ip: req.ip });
    return { secret: base32Encode(secret), otpauthUrl: otpauthUrl(secret, u.username) };
  });

  /** Confirm enrolment with a code from the app; returns the recovery codes exactly once. */
  app.post('/api/v1/auth/mfa/enable', { config: { rateLimit: { max: 10, timeWindow: '1 minute' } }, schema: { tags: ['auth'] } }, async (req) => {
    mfaAvailable();
    const u = requireUser(req);
    const b = z.object({ code: z.string().trim().regex(/^\d{6}$/) }).safeParse(req.body);
    if (!b.success) throw badRequest('Nhập mã 6 số từ ứng dụng xác thực');
    const row = await prisma.user.findUniqueOrThrow({ where: { id: u.id } });
    if (row.mfaEnabled) throw badRequest('Xác thực 2 lớp đã bật');
    if (!row.mfaSecret) throw badRequest('Hãy bắt đầu thiết lập trước');
    const step = verifyTotp(decryptSecret(row.mfaSecret, cfg.MFA_KEY), b.data.code, null);
    if (step === null) throw new ApiError(400, 'mfa_invalid', 'Mã xác thực không đúng — kiểm tra giờ trên điện thoại');
    const codes = newRecoveryCodes();
    await prisma.user.update({ where: { id: u.id }, data: { mfaEnabled: true, mfaLastStep: BigInt(step), mfaRecovery: codes.map(hashRecovery) } });
    await audit({ userId: u.id, action: 'auth.mfa_enabled', ip: req.ip });
    return { ok: true, recoveryCodes: codes };
  });

  /** Turn 2FA off (password + current code). Not allowed for roles that require it. */
  app.post('/api/v1/auth/mfa/disable', { config: { rateLimit: { max: 5, timeWindow: '1 minute' } }, schema: { tags: ['auth'] } }, async (req) => {
    mfaAvailable();
    const u = requireUser(req);
    if (cfg.MFA_REQUIRED_ROLES.includes(u.role)) throw new ApiError(403, 'mfa_required', 'Vai trò của bạn bắt buộc dùng xác thực 2 lớp');
    const b = z.object({ password: z.string().min(1).max(200), code: z.string().trim().min(6).max(20) }).safeParse(req.body);
    if (!b.success) throw badRequest('Thiếu thông tin');
    const row = await prisma.user.findUniqueOrThrow({ where: { id: u.id } });
    if (!row.mfaEnabled || !(await verifyPassword(b.data.password, row.passwordHash)) || !(await checkSecondFactor(row, b.data.code))) {
      throw new ApiError(400, 'invalid_credentials', 'Mật khẩu hoặc mã xác thực không đúng');
    }
    await prisma.user.update({ where: { id: u.id }, data: { mfaEnabled: false, mfaSecret: null, mfaLastStep: null, mfaRecovery: [] } });
    await audit({ userId: u.id, action: 'auth.mfa_disabled', ip: req.ip });
    return { ok: true };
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
    return { user: { ...publicUser(u), mfaSetupRequired: mfaSetupRequired(cfg, u) }, offlineSessionDays: cfg.OFFLINE_SESSION_DAYS, serverTime: new Date().toISOString() };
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
    if (row.lockedUntil && row.lockedUntil > new Date()) throw new ApiError(400, 'invalid_credentials', 'Mật khẩu hiện tại không đúng');
    if (!(await verifyPassword(body.data.current, row.passwordHash))) {
      // Pentest PT-13: guessing the current password with a stolen session counts towards the lockout;
      // once locked, every session (including the stolen one) is signed out.
      if (await recordFailure(row, 'auth.password_change_failed', req.ip)) {
        await revokeAllSessions(u.id);
        clearSessionCookie(reply, cfg.COOKIE_SECURE);
        throw new ApiError(401, 'unauthorized', 'Nhập sai mật khẩu quá nhiều lần — bạn đã bị đăng xuất');
      }
      throw new ApiError(400, 'invalid_credentials', 'Mật khẩu hiện tại không đúng');
    }
    await prisma.user.update({ where: { id: u.id }, data: { passwordHash: await hashPassword(body.data.next), failedLogins: 0, lockedUntil: null } });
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
