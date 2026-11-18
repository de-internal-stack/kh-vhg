/** Collision-resistant IDs generated on the device (works offline, many devices concurrently). */
const ALPHA = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'; // Crockford base32, no ambiguous chars

function rand(n: number) {
  const b = crypto.getRandomValues(new Uint8Array(n));
  return Array.from(b, (x) => ALPHA[x & 31]).join('');
}

/** Human-readable business code, e.g. INS-261117-7K3QD2XM (date + 40 bits random). */
export function newId(prefix: string): string {
  if (prefix === 'N') return `N-${Date.now().toString(36)}-${rand(6)}`;
  const d = new Date();
  const ymd = `${String(d.getFullYear()).slice(2)}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  return `${prefix}-${ymd}-${rand(8)}`;
}

export function uuid(): string {
  return crypto.randomUUID();
}
