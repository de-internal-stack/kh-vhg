/**
 * Two-factor authentication (P3, OWASP ASVS 2.8): RFC 6238 TOTP (SHA-1, 30 s, 6 digits — what every
 * authenticator app supports), built on node:crypto only. Secrets are stored AES-256-GCM encrypted with
 * MFA_KEY, so a database dump alone does not reveal them. Recovery codes are stored as SHA-256 hashes.
 */
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export function base32Encode(buf: Buffer): string {
  let bits = 0, value = 0, out = '';
  for (const b of buf) {
    value = (value << 8) | b;
    bits += 8;
    while (bits >= 5) {
      out += B32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += B32[(value << (5 - bits)) & 31];
  return out;
}
export function base32Decode(s: string): Buffer {
  const clean = s.toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0, value = 0;
  const out: number[] = [];
  for (const c of clean) {
    value = (value << 5) | B32.indexOf(c);
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

export const STEP_SECONDS = 30;
export const currentStep = (now = Date.now()) => Math.floor(now / 1000 / STEP_SECONDS);

export function totpAt(secret: Buffer, step: number): string {
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(step));
  const h = createHmac('sha1', secret).update(msg).digest();
  const off = h[h.length - 1] & 15;
  const n = ((h[off] & 127) << 24) | (h[off + 1] << 16) | (h[off + 2] << 8) | h[off + 3];
  return String(n % 1_000_000).padStart(6, '0');
}

/**
 * Verify a 6-digit code within ±1 step (clock drift). Returns the matched step, or null.
 * Steps <= lastStep are refused: a code (or an earlier one) can never be replayed.
 */
export function verifyTotp(secret: Buffer, code: string, lastStep: number | null, now = Date.now()): number | null {
  if (!/^\d{6}$/.test(code)) return null;
  const cur = currentStep(now);
  for (const step of [cur - 1, cur, cur + 1]) {
    if (lastStep !== null && step <= lastStep) continue;
    const a = Buffer.from(totpAt(secret, step)), b = Buffer.from(code);
    if (timingSafeEqual(a, b)) return step;
  }
  return null;
}

export const newTotpSecret = () => randomBytes(20); // 160 bits (RFC 4226 recommendation)

export function otpauthUrl(secret: Buffer, account: string, issuer = 'VHG QC') {
  const label = encodeURIComponent(`${issuer}:${account}`);
  return `otpauth://totp/${label}?secret=${base32Encode(secret)}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=6&period=${STEP_SECONDS}`;
}

// ── secret encryption at rest ──
function key(mfaKey: string): Buffer {
  const k = Buffer.from(mfaKey, 'base64');
  if (k.length !== 32) throw new Error('MFA_KEY must be 32 random bytes, base64-encoded (openssl rand -base64 32)');
  return k;
}
export function encryptSecret(secret: Buffer, mfaKey: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', key(mfaKey), iv);
  const enc = Buffer.concat([c.update(secret), c.final()]);
  return `v1.${iv.toString('base64')}.${enc.toString('base64')}.${c.getAuthTag().toString('base64')}`;
}
export function decryptSecret(stored: string, mfaKey: string): Buffer {
  const [v, iv, enc, tag] = stored.split('.');
  if (v !== 'v1') throw new Error('unknown MFA secret format');
  const d = createDecipheriv('aes-256-gcm', key(mfaKey), Buffer.from(iv, 'base64'));
  d.setAuthTag(Buffer.from(tag, 'base64'));
  return Buffer.concat([d.update(Buffer.from(enc, 'base64')), d.final()]);
}

// ── recovery codes ──
export const hashRecovery = (code: string) => createHash('sha256').update(code.replace(/[^A-Za-z0-9]/g, '').toUpperCase()).digest('hex');
export function newRecoveryCodes(n = 10): string[] {
  return Array.from({ length: n }, () => {
    const s = base32Encode(randomBytes(7)).slice(0, 10);
    return `${s.slice(0, 5)}-${s.slice(5)}`;
  });
}
