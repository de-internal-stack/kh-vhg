import { AsyncLocalStorage } from 'node:async_hooks';
import { prisma, type Tx } from './db.js';

export interface AuditEntry {
  userId?: string | null;
  action: string;
  entityType?: string;
  entityId?: string;
  detail?: unknown;
  ip?: string;
}

/** Per-request context (set in app.ts onRequest) so every audit row carries the request id. */
export const requestContext = new AsyncLocalStorage<{ requestId: string; ip?: string }>();

/** Where alerts are reported besides the audit table (the Fastify logger once the app is built). */
let alertSink: (alert: Record<string, unknown>) => void = (a) => console.warn(JSON.stringify({ level: 'warn', msg: 'security alert', ...a }));
export function setAlertSink(fn: typeof alertSink) {
  alertSink = fn;
}

/**
 * Suspicious-activity detection (VULN-15). Sliding 10-minute windows kept in memory (single API
 * instance). Thresholds are deliberately conservative: legitimate users almost never hit them.
 */
const WINDOW_MS = 10 * 60_000;
const RULES: { action: (a: string, d: Record<string, unknown>) => boolean; key: (e: AuditEntry) => string | null; limit: number; name: string }[] = [
  // Many authorization denials from one account = probing other users' data (BOLA/IDOR attempts).
  { name: 'authz_probing', limit: 20, action: (a, d) => a === 'sync.rejected' && d.code === 'forbidden', key: (e) => (e.userId ? `u:${e.userId}` : null) },
  // Many failed logins from one address = brute force / credential stuffing.
  { name: 'login_bruteforce', limit: 20, action: (a) => a === 'auth.login_failed' || a === 'auth.login_locked', key: (e) => (e.ip ? `ip:${e.ip}` : null) },
  // Any account lockout is worth a look.
  { name: 'account_locked', limit: 1, action: (a) => a === 'auth.account_locked', key: (e) => (e.userId ? `u:${e.userId}` : null) },
];
const hits = new Map<string, number[]>();
const alerted = new Map<string, number>();

async function detect(entry: AuditEntry, requestId?: string) {
  const d = (entry.detail ?? {}) as Record<string, unknown>;
  for (const r of RULES) {
    if (!r.action(entry.action, d)) continue;
    const k = r.key(entry);
    if (!k) continue;
    const id = `${r.name}|${k}`;
    const now = Date.now();
    const list = (hits.get(id) ?? []).filter((t) => now - t < WINDOW_MS);
    list.push(now);
    hits.set(id, list);
    if (list.length >= r.limit && now - (alerted.get(id) ?? 0) > WINDOW_MS) {
      alerted.set(id, now);
      const alert = { rule: r.name, subject: k, count: list.length, windowMinutes: WINDOW_MS / 60_000, lastAction: entry.action, requestId };
      alertSink(alert);
      await prisma.auditLog.create({ data: { userId: entry.userId ?? null, action: 'security.alert', detail: alert as never, ip: entry.ip, requestId } }).catch(() => undefined);
    }
  }
  if (hits.size > 50_000) hits.clear(); // bound memory under a flood
}

export async function audit(entry: AuditEntry, tx: Tx = prisma) {
  const ctx = requestContext.getStore();
  const ip = entry.ip ?? ctx?.ip;
  await tx.auditLog.create({
    data: {
      userId: entry.userId ?? null,
      action: entry.action,
      entityType: entry.entityType,
      entityId: entry.entityId,
      detail: (entry.detail ?? undefined) as never,
      ip,
      requestId: ctx?.requestId,
    },
  });
  await detect({ ...entry, ip }, ctx?.requestId);
}

/** Test hook: reset detector state. */
export function resetAlertState() {
  hits.clear();
  alerted.clear();
}
