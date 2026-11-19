/**
 * Data retention / minimisation (P3, Decree 13/2023/ND-CP data-minimisation and storage-limitation
 * principles; docs/security/10_DATA_PROTECTION.md). Run daily as the DATABASE OWNER — the API role
 * may not modify the audit trail:
 *   docker compose -f deploy/docker-compose.yml --env-file deploy/.env run --rm migrate node dist/scripts/retention.js
 * Periods are configurable; RETENTION_DRY_RUN=true only reports counts.
 */
import { Prisma } from '@prisma/client';
import { prisma } from '../db.js';

const days = (name: string, def: number) => {
  const v = Number(process.env[name] ?? def);
  if (!Number.isFinite(v) || v < 1) throw new Error(`${name} must be a positive number of days`);
  return v;
};
export const RETENTION = {
  /** client IP in the audit trail is personal data: kept only for incident investigation */
  auditIpDays: () => days('RETENTION_AUDIT_IP_DAYS', 90),
  auditDays: () => days('RETENTION_AUDIT_DAYS', 730),
  sessionDays: () => days('RETENTION_SESSION_DAYS', 30), // after expiry / revocation
  processedMutationDays: () => days('RETENTION_IDEMPOTENCY_DAYS', 90), // > any realistic offline period
  resolvedConflictDays: () => days('RETENTION_CONFLICT_DAYS', 180),
  webhookPayloadDays: () => days('RETENTION_WEBHOOK_PAYLOAD_DAYS', 180), // raw customer data from Base Service
};

const ago = (d: number) => new Date(Date.now() - d * 86400_000);

export async function runRetention(dry = process.env.RETENTION_DRY_RUN === 'true'): Promise<{ dryRun: boolean } & Record<string, number | boolean>> {
  const out: Record<string, number> = {};
  const exec = async (name: string, count: () => Promise<number>, apply: () => Promise<number>) => {
    out[name] = dry ? await count() : await apply();
  };
  const ipCut = ago(RETENTION.auditIpDays());
  await exec('audit_ip_removed',
    () => prisma.auditLog.count({ where: { at: { lt: ipCut }, ip: { not: null } } }),
    async () => (await prisma.auditLog.updateMany({ where: { at: { lt: ipCut }, ip: { not: null } }, data: { ip: null } })).count);
  const auditCut = ago(RETENTION.auditDays());
  await exec('audit_deleted',
    () => prisma.auditLog.count({ where: { at: { lt: auditCut } } }),
    async () => (await prisma.auditLog.deleteMany({ where: { at: { lt: auditCut } } })).count);
  const sessCut = ago(RETENTION.sessionDays());
  const sessWhere = { OR: [{ expiresAt: { lt: sessCut } }, { revokedAt: { lt: sessCut } }] };
  await exec('sessions_deleted', () => prisma.session.count({ where: sessWhere }), async () => (await prisma.session.deleteMany({ where: sessWhere })).count);
  const pmCut = ago(RETENTION.processedMutationDays());
  await exec('processed_mutations_deleted',
    () => prisma.processedMutation.count({ where: { createdAt: { lt: pmCut } } }),
    async () => (await prisma.processedMutation.deleteMany({ where: { createdAt: { lt: pmCut } } })).count);
  const scCut = ago(RETENTION.resolvedConflictDays());
  const scWhere = { resolvedAt: { lt: scCut } };
  await exec('resolved_conflicts_deleted', () => prisma.syncConflict.count({ where: scWhere }), async () => (await prisma.syncConflict.deleteMany({ where: scWhere })).count);
  const whCut = ago(RETENTION.webhookPayloadDays());
  const whWhere = { receivedAt: { lt: whCut }, OR: [{ payload: { not: Prisma.DbNull } }, { rawBody: { not: null } }] };
  await exec('webhook_payloads_cleared',
    () => prisma.webhookEvent.count({ where: whWhere }),
    async () => (await prisma.webhookEvent.updateMany({ where: whWhere, data: { payload: Prisma.DbNull, rawBody: null, headers: {} } })).count);
  if (!dry) {
    await prisma.auditLog.create({ data: { action: 'system.retention', detail: out } });
  }
  return { dryRun: dry, ...out };
}

if (process.argv[1] && /retention\.(ts|js)$/.test(process.argv[1])) {
  runRetention()
    .then((r) => console.log(JSON.stringify(r)))
    .catch((e) => {
      console.error(e);
      process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
}
