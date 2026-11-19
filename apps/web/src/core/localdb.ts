import Dexie, { type Table } from 'dexie';

/**
 * Per-user IndexedDB database "vhgqc-u-<userId>". Data of different users on the same
 * device is physically separated. Never stored in localStorage.
 */
export type Coll = 'inspections' | 'ncrs' | 'capas' | 'loads' | 'notifications' | 'shipExceptions';
export type AnyColl = Coll | 'users' | 'pos';
export const WRITABLE: Coll[] = ['inspections', 'ncrs', 'capas', 'loads', 'notifications', 'shipExceptions'];

export type Json = Record<string, unknown>;

export interface RecordRow {
  key: string; // `${collection}:${id}`
  collection: AnyColl;
  id: string;
  data: Json;
  version: number; // last server version known (0 = never on server)
}

export type OutboxStatus = 'pending' | 'failed' | 'conflict';
export interface OutboxRow {
  seq?: number;
  key: string;
  collection: Coll;
  id: string;
  op: 'upsert' | 'delete';
  baseVersion: number;
  fields: string[];
  data: Json | null;
  mutationId: string;
  status: OutboxStatus;
  attempts: number;
  /** sent at least once without a definitive answer → must not be merged into */
  sent: 0 | 1;
  lastError?: string;
  nextAttemptAt: number;
  createdAt: number;
}

export type AttStatus = 'pending_upload' | 'uploading' | 'uploaded' | 'failed' | 'orphan';
export interface AttRow {
  id: string;
  blob: Blob | null; // null once evicted after confirmed upload
  thumb: Blob;
  mime: string;
  size: number;
  width: number;
  height: number;
  checksum: string;
  originalName?: string;
  originalSize?: number;
  status: AttStatus;
  attempts: number;
  lastError?: string;
  nextAttemptAt: number;
  createdAt: number;
  uploadedAt?: number;
  entity?: { collection: string; id: string };
}

export interface ConflictRow {
  id: string; // server conflict id
  key: string;
  collection: Coll;
  entityId: string;
  fields: string[];
  local: Json | null;
  server: Json | null;
  serverVersion: number;
  serverDeleted: boolean;
  createdAt: number;
}

export interface MetaRow {
  key: string;
  value: unknown;
}

export class UserDB extends Dexie {
  records!: Table<RecordRow, string>;
  outbox!: Table<OutboxRow, number>;
  attachments!: Table<AttRow, string>;
  conflicts!: Table<ConflictRow, string>;
  meta!: Table<MetaRow, string>;
  constructor(userId: string) {
    super(`vhgqc-u-${userId}`);
    // Schema changes MUST add a new version() with an upgrade — never drop user data.
    this.version(1).stores({
      records: '&key, collection',
      outbox: '++seq, key, status',
      attachments: '&id, status, createdAt',
      conflicts: '&id, key',
      meta: '&key',
    });
  }
  async getMeta<T>(key: string, def: T): Promise<T> {
    const r = await this.meta.get(key);
    return r ? (r.value as T) : def;
  }
  setMeta(key: string, value: unknown) {
    return this.meta.put({ key, value });
  }
}

/** Device-level metadata (current session), shared with the service worker. */
export interface SessionInfo {
  user: { id: string; username: string; name: string; role: string; initials: string; color: string; org: string | null; authVersion: number; mfaEnabled?: boolean; mfaSetupRequired?: boolean };
  lastVerifiedAt: number;
  offlineDays: number;
}
export class MetaDB extends Dexie {
  kv!: Table<MetaRow, string>;
  constructor() {
    super('vhgqc-meta');
    this.version(1).stores({ kv: '&key' });
  }
}
export const metaDb = new MetaDB();
export async function getSession(): Promise<SessionInfo | null> {
  return ((await metaDb.kv.get('session'))?.value as SessionInfo) ?? null;
}
export async function setSession(s: SessionInfo | null) {
  if (s) await metaDb.kv.put({ key: 'session', value: s });
  else await metaDb.kv.delete('session');
}
