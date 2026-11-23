import { prisma } from '../db.js';
import type { AuthUser } from '../auth/session.js';

export interface Change {
  collection: string;
  id: string;
  version: number;
  seq: string;
  deleted: boolean;
  data: Record<string, unknown> | null;
}

/**
 * Scope CTEs: which inspections / POs / NCRs a user may see.
 * Mirrors prototype myScope(): admin & lead see everything; QC sees inspections
 * assigned to or followed by them; Merchandiser sees followed inspections (read-only).
 * $1 = user id, $2 = role.
 */
const SCOPE_SQL = `
WITH vi AS (
  SELECT id, po_id, po_ids FROM inspections
  WHERE deleted_at IS NULL AND (
    $2 IN ('admin','lead')
    OR ($2 = 'qc' AND (assigned_to = $1 OR $1 = ANY(followers)))
    OR ($2 = 'mer' AND $1 = ANY(followers)))
), vl AS (
  SELECT id, po_id FROM container_loads
  WHERE deleted_at IS NULL AND ($2 IN ('admin','lead') OR ($2 = 'qc' AND assigned_to = $1))
), vp AS (
  SELECT id FROM purchase_orders WHERE $2 IN ('admin','lead')
  UNION SELECT po_id FROM vi UNION SELECT unnest(po_ids) FROM vi UNION SELECT po_id FROM vl WHERE po_id IS NOT NULL
), vn AS (
  SELECT id FROM ncrs WHERE deleted_at IS NULL AND (
    $2 IN ('admin','lead') OR po_id IN (SELECT id FROM vp) OR created_by = $1 OR $1 = ANY(followers))
)`;

/** Change feed: each sub-select filters by scope; tombstones of in-scope rows are included. */
const FEED_SQL = `${SCOPE_SQL}
SELECT * FROM (
  SELECT 'inspections' AS collection, i.id, i.version, i.seq, i.deleted_at, i.payload FROM inspections i
    WHERE i.seq > $3 AND ($2 IN ('admin','lead') OR ($2 = 'qc' AND (i.assigned_to = $1 OR $1 = ANY(i.followers))) OR ($2 = 'mer' AND $1 = ANY(i.followers)))
  UNION ALL
  SELECT 'ncrs', n.id, n.version, n.seq, n.deleted_at, n.payload FROM ncrs n
    WHERE n.seq > $3 AND ($2 IN ('admin','lead') OR n.id IN (SELECT id FROM vn) OR n.created_by = $1)
  UNION ALL
  SELECT 'capas', c.id, c.version, c.seq, c.deleted_at, c.payload FROM capas c
    WHERE c.seq > $3 AND ($2 IN ('admin','lead') OR c.ncr_id IN (SELECT id FROM vn))
  UNION ALL
  SELECT 'loads', l.id, l.version, l.seq, l.deleted_at, l.payload FROM container_loads l
    WHERE l.seq > $3 AND ($2 IN ('admin','lead') OR ($2 = 'qc' AND l.assigned_to = $1))
  UNION ALL
  SELECT 'notifications', t.id, t.version, t.seq, t.deleted_at, t.payload FROM notifications t
    WHERE t.seq > $3 AND t.to_user = $1
  UNION ALL
  SELECT 'shipExceptions', s.id, s.version, s.seq, s.deleted_at, s.payload FROM ship_exceptions s
    WHERE s.seq > $3 AND ($2 IN ('admin','lead') OR s.id IN (SELECT id FROM vp))
  UNION ALL
  SELECT 'pos', p.id, p.version, p.seq, p.deleted_at,
    jsonb_build_object('id', p.id, 'product', p.product, 'factory', p.factory, 'buyer', p.buyer,
      'etd', to_char(p.etd, 'YYYY-MM-DD'), 'qty', p.qty, 'customFields', p.custom_fields, 'sourceUrl', p.source_url,
      'lines', COALESCE((SELECT jsonb_agg(jsonb_build_object('no', l.no, 'code', l.code, 'name', l.name, 'qty', l.qty, 'unit', l.unit, 'attrs', l.attrs) ORDER BY l.no)
                         FROM po_lines l WHERE l.po_id = p.id), '[]'::jsonb))
    FROM purchase_orders p WHERE p.seq > $3 AND p.id IN (SELECT id FROM vp)
  UNION ALL
  SELECT 'users', u.id, u.version, u.seq, CASE WHEN u.active THEN NULL ELSE u.updated_at END,
    jsonb_build_object('id', u.id, 'name', u.name, 'role', u.role, 'initials', u.initials, 'color', u.color, 'org', u.org)
    FROM users u WHERE u.seq > $3
) feed
ORDER BY seq
LIMIT $4`;

/** Fingerprint of the user's visible scope. When it changes, the client does a full resync + prune. */
const SCOPE_KEY_SQL = `${SCOPE_SQL}
SELECT md5(
  coalesce((SELECT string_agg(id, ',' ORDER BY id) FROM vi), '') || '|' ||
  coalesce((SELECT string_agg(id, ',' ORDER BY id) FROM vp), '') || '|' ||
  coalesce((SELECT string_agg(id, ',' ORDER BY id) FROM vn), '') || '|' ||
  coalesce((SELECT string_agg(id, ',' ORDER BY id) FROM vl), '')) AS k`;

/**
 * May `user` see the stored row `coll/id` (live or tombstone)? Same rules as the pull feed.
 * Used by push so that conflict/idempotency answers never reveal records outside the user's scope.
 * $1 = user id, $2 = role, $3 = record id.
 */
const VISIBLE_SQL: Record<string, string> = {
  inspections: `SELECT EXISTS (SELECT 1 FROM inspections i WHERE i.id = $3 AND (
      ($2 = 'qc' AND (i.assigned_to = $1 OR $1 = ANY(i.followers))) OR ($2 = 'mer' AND $1 = ANY(i.followers)))) AS ok`,
  ncrs: `${SCOPE_SQL} SELECT EXISTS (SELECT 1 FROM ncrs n WHERE n.id = $3 AND (n.id IN (SELECT id FROM vn) OR n.created_by = $1)) AS ok`,
  capas: `${SCOPE_SQL} SELECT EXISTS (SELECT 1 FROM capas c WHERE c.id = $3 AND c.ncr_id IN (SELECT id FROM vn)) AS ok`,
  loads: `SELECT EXISTS (SELECT 1 FROM container_loads l WHERE l.id = $3 AND $2 = 'qc' AND l.assigned_to = $1) AS ok`,
  notifications: `SELECT EXISTS (SELECT 1 FROM notifications t WHERE t.id = $3 AND t.to_user = $1) AS ok`,
  shipExceptions: `${SCOPE_SQL} SELECT EXISTS (SELECT 1 FROM ship_exceptions s WHERE s.id = $3 AND s.id IN (SELECT id FROM vp)) AS ok`,
};

export async function canViewRecord(db: Pick<typeof prisma, '$queryRawUnsafe'>, user: AuthUser, collection: string, id: string): Promise<boolean> {
  if (user.role === 'admin' || user.role === 'lead') return true;
  const sql = VISIBLE_SQL[collection];
  if (!sql) return false;
  const rows = await db.$queryRawUnsafe<{ ok: boolean }[]>(sql, user.id, user.role, id);
  return !!rows[0]?.ok;
}

/**
 * F-5: commercial data from the PO source (prices, amounts, bank accounts, payment terms, legal reps, approvers)
 * is not needed for inspection and must not reach QC devices (incl. third-party / outsourcing QC).
 */
const COMMERCIAL = /tiền|(?<!đánh )giá|price|amount|vat|t[aà]i kho[aả]n|account|bank|ng[aâ]n h[aà]ng|payment|thanh to[aá]n|đại diện|representative|ch[uứ]c v[uụ]|danh x[uư]ng|m[aã] s[oố] thu[eế]|tax|k[eế] to[aá]n|bod|coo|ph[eê] duy[eệ]t|beneficiary|swift|incoterm|ph[aá]p nh[aâ]n/i;
type Attr = { label?: unknown; value?: unknown; details?: Attr[] };
const keep = (a: Attr) => !COMMERCIAL.test(String(a?.label ?? ''));
export function stripCommercial(po: Record<string, unknown>): Record<string, unknown> {
  const cf = Array.isArray(po.customFields) ? (po.customFields as Attr[]) : null;
  const lines = Array.isArray(po.lines) ? (po.lines as Record<string, unknown>[]) : [];
  return {
    ...po,
    sourceUrl: null,
    customFields: cf ? cf.filter(keep).map((f) => (Array.isArray(f.details) ? { ...f, details: f.details.filter(keep) } : f)) : po.customFields,
    lines: lines.map((l) => (Array.isArray(l.attrs) ? { ...l, attrs: (l.attrs as Attr[]).filter(keep) } : l)),
  };
}

export async function pullChanges(user: AuthUser, cursor: bigint, limit: number) {
  const rows = await prisma.$queryRawUnsafe<
    { collection: string; id: string; version: number; seq: bigint; deleted_at: Date | null; payload: Record<string, unknown> }[]
  >(FEED_SQL, user.id, user.role, cursor, limit + 1);
  const hasMore = rows.length > limit;
  const page = rows.slice(0, limit);
  const changes: Change[] = page.map((r) => ({
    collection: r.collection, id: r.id, version: r.version, seq: r.seq.toString(), deleted: !!r.deleted_at,
    data: r.deleted_at ? null : r.collection === 'pos' && user.role === 'qc' ? stripCommercial(r.payload) : r.payload,
  }));
  const next = page.length ? page[page.length - 1].seq : cursor;
  // "f5": bumped when the payload shape for a role changes (F-5 stripped commercial PO data) → one full resync + prune.
  let scopeKey = `${user.role}:${user.authVersion}:f5b`;
  if (user.role === 'qc' || user.role === 'mer') {
    const k = await prisma.$queryRawUnsafe<{ k: string }[]>(SCOPE_KEY_SQL, user.id, user.role);
    scopeKey += ':' + k[0].k;
  }
  return { changes, cursor: next.toString(), hasMore, scopeKey, serverTime: new Date().toISOString() };
}
