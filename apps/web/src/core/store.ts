/**
 * Local-first store bridging the prototype's in-memory `DB` object and IndexedDB.
 *
 *  - The legacy UI mutates `DB` and calls saveDB() → commit().
 *  - commit() diffs every record against its last persisted snapshot, writes changed
 *    records + outbox mutations in ONE IndexedDB transaction (atomic), then notifies sync.
 *  - Remote changes (pull / push results) are applied to IndexedDB and the in-memory DB,
 *    never overwriting records that still have unsent local changes.
 */
import { WRITABLE, type Coll, type AnyColl, type Json, type OutboxRow, type RecordRow, UserDB } from './localdb';
import { uuid } from './ids';

export type LegacyDB = {
  inspections: Json[]; ncrs: Json[]; capas: Json[]; loads: Json[]; notifications: Json[];
  shipExceptions: Record<string, Json>;
  _v2?: boolean; _v3?: boolean;
};

const ARRAY_COLLS: Coll[] = ['inspections', 'ncrs', 'capas', 'loads', 'notifications'];
const keyOf = (c: string, id: string) => `${c}:${id}`;
const ATT_RE = /\/files\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\//g;

export interface CommitInfo { changedKeys: string[] }

export class Store {
  db: LegacyDB = emptyDB();
  private snap = new Map<string, string>(); // key → JSON at last persist
  private versions = new Map<string, number>();
  private listeners = new Set<(i: CommitInfo) => void>();
  private committing: Promise<CommitInfo> = Promise.resolve({ changedKeys: [] });
  /** attachment id → owning record (derived from references in record payloads) */
  attRefs = new Map<string, { collection: string; id: string }>();

  constructor(public local: UserDB) {}

  onCommit(fn: (i: CommitInfo) => void) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  async load() {
    const rows = await this.local.records.toArray();
    const db = emptyDB();
    const users: Json[] = [], pos: Json[] = [];
    for (const r of rows) {
      this.snap.set(r.key, JSON.stringify(r.data));
      this.versions.set(r.key, r.version);
      if (r.collection === 'users') users.push(r.data);
      else if (r.collection === 'pos') pos.push(r.data);
      else if (r.collection === 'shipExceptions') db.shipExceptions[r.id] = structuredClone(r.data);
      else (db[r.collection as Exclude<Coll, 'shipExceptions'>] as Json[]).push(structuredClone(r.data));
    }
    sortRecords(db);
    this.db = db;
    replaceArray(USERS, users.sort((a, b) => String(a.name).localeCompare(String(b.name))));
    replaceArray(POS, pos.sort((a, b) => String(a.id).localeCompare(String(b.id))));
    this.reindexAttachments();
  }

  /** Iterate current in-memory records of writable collections. */
  private *current(): Generator<[Coll, string, Json]> {
    for (const c of ARRAY_COLLS) for (const r of this.db[c] as Json[]) if (r && r.id != null) yield [c, String(r.id), r];
    for (const [poId, r] of Object.entries(this.db.shipExceptions ?? {})) if (r) yield ['shipExceptions', poId, r];
  }

  /** Persist local changes. Serialized: concurrent calls run one after another. */
  commit(): Promise<CommitInfo> {
    this.committing = this.committing.then(() => this.doCommit(), () => this.doCommit());
    return this.committing;
  }

  private async doCommit(): Promise<CommitInfo> {
    const seen = new Set<string>();
    const changes: { coll: Coll; id: string; key: string; json: string | null; data: Json | null; fields: string[] }[] = [];
    for (const [coll, id, rec] of this.current()) {
      const key = keyOf(coll, id);
      seen.add(key);
      const json = JSON.stringify(rec);
      const old = this.snap.get(key);
      if (old === json) continue;
      const data = JSON.parse(json) as Json;
      const prev = old ? (JSON.parse(old) as Json) : null;
      const fields = prev
        ? Object.keys({ ...prev, ...data }).filter((k) => JSON.stringify(prev[k]) !== JSON.stringify(data[k]))
        : Object.keys(data);
      changes.push({ coll, id, key, json, data, fields });
    }
    for (const key of this.snap.keys()) {
      const [coll, ...rest] = key.split(':');
      if (!(WRITABLE as string[]).includes(coll) || seen.has(key)) continue;
      changes.push({ coll: coll as Coll, id: rest.join(':'), key, json: null, data: null, fields: [] });
    }
    if (!changes.length) return { changedKeys: [] };

    const now = Date.now();
    await this.local.transaction('rw', this.local.records, this.local.outbox, async () => {
      for (const ch of changes) {
        const version = this.versions.get(ch.key) ?? 0;
        if (ch.data) await this.local.records.put({ key: ch.key, collection: ch.coll, id: ch.id, data: ch.data, version });
        else await this.local.records.delete(ch.key);
        // Coalesce into the latest never-sent entry for this record, else append a new one.
        const entries = await this.local.outbox.where('key').equals(ch.key).sortBy('seq');
        const last = entries[entries.length - 1];
        if (last && last.sent === 0 && last.status === 'pending') {
          if (!ch.data) {
            if (last.baseVersion === 0) await this.local.outbox.delete(last.seq!); // created & deleted locally → nothing to send
            else await this.local.outbox.update(last.seq!, { op: 'delete', data: null, fields: [], mutationId: uuid() });
          } else {
            const fields = [...new Set([...last.fields, ...ch.fields])];
            await this.local.outbox.update(last.seq!, { op: 'upsert', data: ch.data, fields, mutationId: uuid() });
          }
        } else if (ch.data || version > 0 || entries.length) {
          const row: OutboxRow = {
            key: ch.key, collection: ch.coll, id: ch.id, op: ch.data ? 'upsert' : 'delete', baseVersion: version,
            fields: ch.data ? ch.fields : [], data: ch.data, mutationId: uuid(), status: 'pending', attempts: 0, sent: 0,
            nextAttemptAt: now, createdAt: now,
          };
          await this.local.outbox.add(row);
        }
      }
    });
    for (const ch of changes) {
      if (ch.json) this.snap.set(ch.key, ch.json);
      else this.snap.delete(ch.key);
    }
    this.reindexAttachments();
    const info = { changedKeys: changes.map((c) => c.key) };
    this.listeners.forEach((l) => l(info));
    return info;
  }

  async hasPending(key: string) {
    return (await this.local.outbox.where('key').equals(key).count()) > 0;
  }

  /**
   * Apply a server version of a record (from pull or a push result).
   * Skips records that still have local outbox entries (local edits win until pushed).
   * Returns true if the in-memory DB changed.
   */
  async applyServer(collection: AnyColl, id: string, version: number, data: Json | null, opts: { force?: boolean } = {}): Promise<boolean> {
    const key = keyOf(collection, id);
    if (!opts.force && (WRITABLE as string[]).includes(collection) && (await this.hasPending(key))) {
      return false;
    }
    if (data) await this.local.records.put({ key, collection, id, data, version } as RecordRow);
    else await this.local.records.delete(key);
    this.versions.set(key, version);
    if (collection === 'users' || collection === 'pos') {
      const arr = collection === 'users' ? USERS : POS;
      const i = arr.findIndex((x) => x.id === id);
      if (data) {
        if (i >= 0) arr[i] = data;
        else arr.push(data);
      } else if (i >= 0) arr.splice(i, 1);
      return true;
    }
    const json = data ? JSON.stringify(data) : null;
    if (json === (this.snap.get(key) ?? null)) return false;
    if (json) this.snap.set(key, json);
    else this.snap.delete(key);
    if (collection === 'shipExceptions') {
      if (data) this.db.shipExceptions[id] = structuredClone(data);
      else delete this.db.shipExceptions[id];
    } else {
      const arr = this.db[collection as Exclude<Coll, 'shipExceptions'>] as Json[];
      const i = arr.findIndex((x) => String(x.id) === id);
      if (data) {
        if (i >= 0) arr[i] = structuredClone(data);
        else arr.push(structuredClone(data));
      } else if (i >= 0) arr.splice(i, 1);
    }
    this.reindexAttachments();
    return true;
  }

  setVersion(key: string, version: number) {
    this.versions.set(key, version);
  }
  getVersion(key: string) {
    return this.versions.get(key) ?? 0;
  }

  /** Remove local records not present on the server any more (scope shrink), except unsynced ones. */
  async prune(collectionIds: Map<string, Set<string>>) {
    const rows = await this.local.records.toArray();
    let changed = false;
    for (const r of rows) {
      const seen = collectionIds.get(r.collection);
      if (!seen || seen.has(r.id)) continue;
      if (await this.hasPending(r.key)) continue;
      await this.applyServer(r.collection, r.id, r.version, null, { force: true });
      changed = true;
    }
    return changed;
  }

  reindexAttachments() {
    const m = new Map<string, { collection: string; id: string }>();
    for (const [coll, id, rec] of this.current()) {
      for (const match of JSON.stringify(rec).matchAll(ATT_RE)) if (!m.has(match[1])) m.set(match[1], { collection: coll, id });
    }
    this.attRefs = m;
  }

  /** Find the photo object (by url) and its owning record — for captions / replace in the viewer. */
  findPhoto(url: string): { photo: Json; collection: Coll; record: Json } | null {
    for (const [coll, , rec] of this.current()) {
      const hit = findObj(rec, (o) => o.url === url);
      if (hit) return { photo: hit, collection: coll, record: rec };
    }
    return null;
  }
}

function findObj(node: unknown, pred: (o: Json) => boolean, depth = 0): Json | null {
  if (!node || typeof node !== 'object' || depth > 12) return null;
  if (Array.isArray(node)) {
    for (const x of node) {
      const r = findObj(x, pred, depth + 1);
      if (r) return r;
    }
    return null;
  }
  const o = node as Json;
  if (pred(o)) return o;
  for (const v of Object.values(o)) {
    const r = findObj(v, pred, depth + 1);
    if (r) return r;
  }
  return null;
}

export function emptyDB(): LegacyDB {
  // _v2/_v3 mark the prototype's demo-data migrations as done so they never inject demo records.
  return { inspections: [], ncrs: [], capas: [], loads: [], notifications: [], shipExceptions: {}, _v2: true, _v3: true };
}

function sortRecords(db: LegacyDB) {
  db.notifications.sort((a, b) => String(b.at ?? '').localeCompare(String(a.at ?? '')));
}

function replaceArray(target: Json[], items: Json[]) {
  target.length = 0;
  target.push(...items);
}
