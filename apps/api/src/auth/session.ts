import { createHash, randomBytes } from 'node:crypto';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { Role } from '@prisma/client';
import { prisma } from '../db.js';
import { unauthorized, forbidden } from '../lib/errors.js';

export const SESSION_COOKIE = 'vhg_sid';

export interface AuthUser {
  id: string;
  username: string;
  name: string;
  role: Role;
  initials: string;
  color: string;
  org: string | null;
  authVersion: number;
}

declare module 'fastify' {
  interface FastifyRequest {
    user?: AuthUser;
  }
}

const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');

export async function createSession(userId: string, days: number, userAgent?: string) {
  const token = randomBytes(32).toString('base64url');
  const expiresAt = new Date(Date.now() + days * 86400_000);
  await prisma.session.create({ data: { userId, tokenHash: sha256(token), expiresAt, userAgent: userAgent?.slice(0, 300) } });
  return { token, expiresAt };
}

export async function revokeSession(token: string) {
  await prisma.session.updateMany({ where: { tokenHash: sha256(token), revokedAt: null }, data: { revokedAt: new Date() } });
}

export async function revokeAllSessions(userId: string) {
  await prisma.session.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } });
}

/** Resolve the session cookie → user. Sliding expiry is refreshed at most every 10 min. */
export async function resolveSession(token: string | undefined, days: number): Promise<AuthUser | null> {
  if (!token || token.length > 100) return null;
  const s = await prisma.session.findUnique({ where: { tokenHash: sha256(token) }, include: { user: true } });
  if (!s || s.revokedAt || s.expiresAt < new Date() || !s.user.active) return null;
  if (Date.now() - s.lastSeenAt.getTime() > 600_000) {
    await prisma.session.update({
      where: { id: s.id },
      data: { lastSeenAt: new Date(), expiresAt: new Date(Date.now() + days * 86400_000) },
    });
  }
  const u = s.user;
  return { id: u.id, username: u.username, name: u.name, role: u.role, initials: u.initials, color: u.color, org: u.org, authVersion: u.authVersion };
}

export function requireUser(req: FastifyRequest): AuthUser {
  if (!req.user) throw unauthorized();
  return req.user;
}

export function requireRole(req: FastifyRequest, ...roles: Role[]): AuthUser {
  const u = requireUser(req);
  if (!roles.includes(u.role)) throw forbidden();
  return u;
}

export function setSessionCookie(reply: FastifyReply, token: string, expiresAt: Date, secure: boolean) {
  reply.setCookie(SESSION_COOKIE, token, { httpOnly: true, secure, sameSite: 'lax', path: '/', expires: expiresAt });
}

export function clearSessionCookie(reply: FastifyReply, secure: boolean) {
  reply.clearCookie(SESSION_COOKIE, { httpOnly: true, secure, sameSite: 'lax', path: '/' });
}

export function publicUser(u: AuthUser) {
  return { id: u.id, username: u.username, name: u.name, role: u.role, initials: u.initials, color: u.color, org: u.org, authVersion: u.authVersion };
}
