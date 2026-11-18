import { randomBytes, scrypt as _scrypt, timingSafeEqual } from 'node:crypto';

// scrypt N=2^15, r=8, p=1 (~32 MiB) — OWASP-recommended; built into Node, no native deps.
const N = 32768, R = 8, P = 1, KEYLEN = 64, MAXMEM = 64 * 1024 * 1024;

function scrypt(pw: string, salt: Buffer, len: number, n: number, r: number, p: number): Promise<Buffer> {
  return new Promise((res, rej) =>
    _scrypt(pw.normalize('NFC'), salt, len, { N: n, r, p, maxmem: MAXMEM }, (e, k) => (e ? rej(e) : res(k))),
  );
}

export async function hashPassword(pw: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await scrypt(pw, salt, KEYLEN, N, R, P);
  return `scrypt$${N}$${R}$${P}$${salt.toString('base64')}$${key.toString('base64')}`;
}

export async function verifyPassword(pw: string, stored: string): Promise<boolean> {
  const parts = stored.split('$');
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false;
  const [, n, r, p, saltB64, keyB64] = parts;
  const expected = Buffer.from(keyB64, 'base64');
  const key = await scrypt(pw, Buffer.from(saltB64, 'base64'), expected.length, Number(n), Number(r), Number(p));
  return key.length === expected.length && timingSafeEqual(key, expected);
}

/** Dummy verification so unknown usernames take the same time as wrong passwords. */
let dummy: string | null = null;
export async function burnTime(pw: string) {
  dummy ??= await hashPassword('dummy-password-for-timing');
  await verifyPassword(pw, dummy);
}

/** Frequently used / leaked passwords (lower-cased, compared after removing digits & symbols too). */
const COMMON = new Set([
  'password', 'matkhau', 'qwerty', 'qwertyuiop', 'abc123', 'admin', 'administrator', 'welcome', 'letmein', 'iloveyou',
  'changeme', 'vhgqc', 'vhg', 'vietnam', 'abcd', 'abcdef', 'zxcvbnm', 'asdfgh', 'test', 'demo', 'login', 'user',
]);

/**
 * Password policy (VULN-09, OWASP ASVS 2.1): ≥ 10 chars, not trivially guessable, not containing
 * the username, not a single repeated character or simple sequence. Applies when a password is SET;
 * existing hashes keep working.
 */
export function passwordPolicyError(pw: string, username?: string): string | null {
  if (pw.length < 10) return 'Mật khẩu tối thiểu 10 ký tự';
  if (pw.length > 200) return 'Mật khẩu quá dài';
  const low = pw.toLowerCase();
  if (/^(.)\1+$/.test(pw) || '0123456789012345678901234567890'.includes(pw) || 'abcdefghijklmnopqrstuvwxyz'.includes(low)) return 'Mật khẩu quá đơn giản';
  // "Admin@12345", "Password123!" …: a common word followed only by digits/symbols.
  const word = /^([a-z]+)[^a-z]*$/.exec(low)?.[1];
  if (COMMON.has(low) || (word && COMMON.has(word))) return 'Mật khẩu quá phổ biến — hãy chọn mật khẩu khác';
  if (username && username.length >= 3 && low.includes(username.toLowerCase())) return 'Mật khẩu không được chứa tên đăng nhập';
  if (new Set(pw).size < 4) return 'Mật khẩu cần nhiều ký tự khác nhau hơn';
  return null;
}

/** Account lockout: after LOCK_AFTER consecutive failures, lock 15 min, doubling every further 5 failures (max 1 h — bounds how long an attacker can keep a victim, e.g. admin, locked out). */
export const LOCK_AFTER = 5;
export function lockDurationMs(failedLogins: number): number {
  if (failedLogins < LOCK_AFTER) return 0;
  const steps = Math.floor((failedLogins - LOCK_AFTER) / LOCK_AFTER);
  return Math.min(15 * 60_000 * 2 ** steps, 3600_000);
}
