/**
 * Authentication + offline session.
 *  - Login is online only (server verifies password; session = HttpOnly cookie).
 *  - The user profile is cached on the device; the app may then be reopened offline for
 *    OFFLINE_SESSION_DAYS since the last successful online check. No password is stored.
 *  - On every start with network the session and role are re-validated (/auth/me).
 */
import { api, ApiError } from './api';
import { getSession, setSession, type SessionInfo } from './localdb';

export type User = SessionInfo['user'];
export type SessionInfoT = SessionInfo;
export type RestoreResult =
  | { status: 'online'; session: SessionInfo; roleChanged: boolean }
  | { status: 'offline'; session: SessionInfo }
  | { status: 'expired'; reason: string; session: SessionInfo | null }
  | { status: 'none' };

/** The password was right but the account uses two-factor authentication: ask for a code. */
export class MfaRequired extends Error {
  constructor(public mfaToken: string) {
    super('mfa_required');
  }
}

type LoginResponse = { user: User; offlineSessionDays: number } | { mfaRequired: true; mfaToken: string };

async function saveSession(r: { user: User; offlineSessionDays: number }): Promise<SessionInfo> {
  const s: SessionInfo = { user: r.user, lastVerifiedAt: Date.now(), offlineDays: r.offlineSessionDays };
  await setSession(s);
  return s;
}

export async function login(username: string, password: string): Promise<SessionInfo> {
  const r = await api<LoginResponse>('/api/v1/auth/login', { body: { username, password } });
  if ('mfaRequired' in r) throw new MfaRequired(r.mfaToken);
  return saveSession(r);
}

/** Second step: a 6-digit TOTP code or a recovery code. */
export async function loginMfa(mfaToken: string, code: string): Promise<SessionInfo> {
  return saveSession(await api<{ user: User; offlineSessionDays: number }>('/api/v1/auth/login/mfa', { body: { mfaToken, code } }));
}

export async function restore(): Promise<RestoreResult> {
  const s = await getSession();
  if (!s) return { status: 'none' };
  try {
    const r = await api<{ user: User; offlineSessionDays: number }>('/api/v1/auth/me', { timeoutMs: 6000 });
    if (r.user.id !== s.user.id) return { status: 'expired', reason: 'Phiên không khớp tài khoản trên máy', session: s };
    const roleChanged = r.user.role !== s.user.role || r.user.authVersion !== s.user.authVersion;
    const ns: SessionInfo = { user: r.user, lastVerifiedAt: Date.now(), offlineDays: r.offlineSessionDays };
    await setSession(ns);
    return { status: 'online', session: ns, roleChanged };
  } catch (e) {
    if (e instanceof ApiError && e.kind === 'auth') return { status: 'expired', reason: 'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.', session: s };
    if (e instanceof ApiError && (e.kind === 'network' || e.kind === 'server')) {
      const age = Date.now() - s.lastVerifiedAt;
      if (age <= s.offlineDays * 86400_000) return { status: 'offline', session: s };
      return { status: 'expired', reason: `Đã quá ${s.offlineDays} ngày chưa kết nối — cần có mạng để xác thực lại.`, session: s };
    }
    throw e;
  }
}

export async function logoutServer() {
  try {
    await api('/api/v1/auth/logout', { method: 'POST', body: {}, timeoutMs: 6000 });
  } catch { /* offline logout: cookie will expire; local session cleared anyway */ }
  await setSession(null);
}
