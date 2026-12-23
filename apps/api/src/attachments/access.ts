import { prisma } from '../db.js';
import type { AuthUser } from '../auth/session.js';

export const ATTACHABLE = ['inspections', 'ncrs', 'loads', 'capas'] as const;
export type Attachable = (typeof ATTACHABLE)[number];

/**
 * Can `user` see the business record? Same rules as the sync scope (pull.ts).
 * Knowing an attachment id is never enough — access always derives from the owning record.
 */
export async function canViewEntity(user: AuthUser, entityType: string, entityId: string): Promise<'ok' | 'missing' | 'denied'> {
  const sql: Record<Attachable, string> = {
    inspections: `SELECT (i.deleted_at IS NULL) AS live, ($2 IN ('admin','lead') OR ($2='qc' AND (i.assigned_to=$1 OR $1=ANY(i.followers))) OR ($2='mer' AND $1=ANY(i.followers))) AS ok
                  FROM inspections i WHERE i.id=$3`,
    ncrs: `SELECT (n.deleted_at IS NULL) AS live, ($2 IN ('admin','lead') OR n.created_by=$1 OR $1=ANY(n.followers) OR EXISTS (
             SELECT 1 FROM inspections i WHERE i.deleted_at IS NULL AND (i.po_id=n.po_id OR n.po_id=ANY(i.po_ids))
               AND (($2='qc' AND (i.assigned_to=$1 OR $1=ANY(i.followers))) OR ($2='mer' AND $1=ANY(i.followers))))) AS ok
           FROM ncrs n WHERE n.id=$3`,
    loads: `SELECT (l.deleted_at IS NULL) AS live, ($2 IN ('admin','lead') OR ($2='qc' AND l.assigned_to=$1)) AS ok FROM container_loads l WHERE l.id=$3`,
    capas: `SELECT (c.deleted_at IS NULL) AS live, ($2 IN ('admin','lead')) AS ok FROM capas c WHERE c.id=$3`,
  };
  if (!(ATTACHABLE as readonly string[]).includes(entityType)) return 'denied';
  const rows = await prisma.$queryRawUnsafe<{ live: boolean; ok: boolean }[]>(sql[entityType as Attachable], user.id, user.role, entityId);
  if (!rows.length) return 'missing';
  return rows[0].ok ? 'ok' : 'denied';
}

/** Upload rights: viewers who may add photos (not Merchandiser, which is read-only). */
export function canUploadRole(user: AuthUser) {
  return user.role !== 'mer';
}

/**
 * Pentest PT-14: uploading needs the right to put the photo INTO the record, not just to see it.
 * Mirrors sync/rules.ts: inspections and container loads → the assigned QC (or Lead/Admin);
 * NCRs → any QC who can see the NCR (they may add photos to it); CAPAs → Lead/Admin.
 */
export async function canUploadTo(user: AuthUser, entityType: string, entityId: string): Promise<boolean> {
  if (user.role === 'admin' || user.role === 'lead') return true;
  if (user.role !== 'qc') return false;
  if (entityType === 'ncrs') return true; // visibility already checked by canViewEntity
  const table = entityType === 'inspections' ? 'inspections' : entityType === 'loads' ? 'container_loads' : null;
  if (!table) return false;
  const rows = await prisma.$queryRawUnsafe<{ ok: boolean }[]>(`SELECT (assigned_to = $1) AS ok FROM "${table}" WHERE id = $2`, user.id, entityId);
  return !!rows[0]?.ok;
}
