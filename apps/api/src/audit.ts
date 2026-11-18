import { prisma, type Tx } from './db.js';

export interface AuditEntry {
  userId?: string | null;
  action: string;
  entityType?: string;
  entityId?: string;
  detail?: unknown;
  ip?: string;
}

export async function audit(entry: AuditEntry, tx: Tx = prisma) {
  await tx.auditLog.create({
    data: {
      userId: entry.userId ?? null,
      action: entry.action,
      entityType: entry.entityType,
      entityId: entry.entityId,
      detail: (entry.detail ?? undefined) as never,
      ip: entry.ip,
    },
  });
}
