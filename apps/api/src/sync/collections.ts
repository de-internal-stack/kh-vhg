/**
 * Registry of synced business collections. Maps the client-side collection name
 * (identical to the prototype's DB.<name>) to its PostgreSQL table and the typed
 * columns extracted from the record payload. Table/column names here are a fixed
 * whitelist — they are the only identifiers ever interpolated into SQL.
 */
export type Writable = 'inspections' | 'ncrs' | 'capas' | 'loads' | 'notifications' | 'shipExceptions';
export type ReadOnly = 'users' | 'pos';
export type CollectionName = Writable | ReadOnly;

type ColKind = 'text' | 'ts' | 'textarr' | 'bool';
export interface ColumnDef {
  column: string;
  kind: ColKind;
  from: (p: Record<string, unknown>) => unknown;
  required?: boolean;
}
export interface CollectionDef {
  name: Writable;
  table: string;
  columns: ColumnDef[];
}

const str = (v: unknown) => (typeof v === 'string' && v.length ? v : null);
const arr = (v: unknown) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []);

export const COLLECTIONS: Record<Writable, CollectionDef> = {
  inspections: {
    name: 'inspections',
    table: 'inspections',
    columns: [
      { column: 'type', kind: 'text', from: (p) => str(p.type), required: true },
      { column: 'po_id', kind: 'text', from: (p) => str(p.poId), required: true },
      { column: 'assigned_to', kind: 'text', from: (p) => str(p.assignedTo) },
      { column: 'created_by', kind: 'text', from: (p) => str(p.createdBy) },
      { column: 'status', kind: 'text', from: (p) => str(p.status) ?? 'pending' },
      { column: 'due_date', kind: 'ts', from: (p) => p.dueDate },
      { column: 'submitted_at', kind: 'ts', from: (p) => p.submittedAt },
      { column: 'approved_at', kind: 'ts', from: (p) => p.approvedAt },
      { column: 'followers', kind: 'textarr', from: (p) => arr(p.followers) },
      { column: 'po_ids', kind: 'textarr', from: (p) => arr(p.pos) },
    ],
  },
  ncrs: {
    name: 'ncrs',
    table: 'ncrs',
    columns: [
      { column: 'insp_id', kind: 'text', from: (p) => str(p.inspId) },
      { column: 'po_id', kind: 'text', from: (p) => str(p.poId) },
      { column: 'severity', kind: 'text', from: (p) => str(p.severity) },
      { column: 'status', kind: 'text', from: (p) => str(p.status) ?? 'open' },
      { column: 'created_by', kind: 'text', from: (p) => str(p.createdBy) },
      { column: 'followers', kind: 'textarr', from: (p) => arr(p.followers) },
    ],
  },
  capas: {
    name: 'capas',
    table: 'capas',
    columns: [
      { column: 'ncr_id', kind: 'text', from: (p) => str(p.ncrId) },
      { column: 'po_id', kind: 'text', from: (p) => str(p.poId) },
      { column: 'status', kind: 'text', from: (p) => str(p.status) ?? 'open' },
      { column: 'responsible', kind: 'text', from: (p) => str(p.responsible) },
    ],
  },
  loads: {
    name: 'loads',
    table: 'container_loads',
    columns: [
      { column: 'po_id', kind: 'text', from: (p) => str(p.poId) },
      { column: 'assigned_to', kind: 'text', from: (p) => str(p.assignedTo) },
      { column: 'status', kind: 'text', from: (p) => str(p.status) ?? 'open' },
    ],
  },
  notifications: {
    name: 'notifications',
    table: 'notifications',
    columns: [
      { column: 'to_user', kind: 'text', from: (p) => str(p.to), required: true },
      { column: 'read', kind: 'bool', from: (p) => p.read === true },
    ],
  },
  shipExceptions: { name: 'shipExceptions', table: 'ship_exceptions', columns: [] },
};

export const WRITABLE = Object.keys(COLLECTIONS) as Writable[];
export const isWritable = (c: string): c is Writable => (WRITABLE as string[]).includes(c);

export const ID_RE = /^[A-Za-z0-9._-]{1,80}$/;

/** Convert a payload value into the SQL parameter for a typed column. */
export function columnValue(def: ColumnDef, payload: Record<string, unknown>): unknown {
  const v = def.from(payload);
  if (def.kind === 'ts') {
    if (v == null || v === '') return null;
    const d = new Date(String(v));
    return Number.isNaN(d.getTime()) ? null : d;
  }
  return v;
}
