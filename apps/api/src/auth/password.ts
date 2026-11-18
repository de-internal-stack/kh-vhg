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

export function passwordPolicyError(pw: string): string | null {
  if (pw.length < 8) return 'Mật khẩu tối thiểu 8 ký tự';
  if (pw.length > 200) return 'Mật khẩu quá dài';
  return null;
}
