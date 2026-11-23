/**
 * Sync engine — Local first, sync later.
 * Cycle: push outbox (ordered, idempotent) → upload photos (≤2 parallel) → pull changes
 * (cursor, paginated; full resync + prune when the user's scope changes).
 * Triggers: start, online, tab visible/focus, local change (debounced), periodic timer, manual.
 * Does not trust navigator.onLine — reachability is decided by real requests.
 * One tab syncs at a time (Web Locks); other tabs are told to reload changed records.
 */
import { api, ApiError } from './api';
import type { Store } from './store';
import type { AttRow, Coll, Json, OutboxRow, UserDB } from './localdb';
import { uuid } from './ids';

type MutationResult =
  | { mutationId: string; status: 'applied'; version: number; data: Json | null; deleted: boolean }
  | { mutationId: string; status: 'conflict'; conflictId: string; fields: string[]; serverVersion: number; serverData: Json | null; serverDeleted: boolean }
  | { mutationId: string; status: 'rejected'; code: string; message: string };

export interface SyncState {
  reachable: boolean | null; // null = unknown yet
  syncing: boolean;
  sessionExpired: boolean;
  lastSyncAt: number | null;
  lastError: string | null;
  pendingRecords: number;
  failedRecords: number;
  conflicts: number;
  pendingPhotos: number;
  failedPhotos: number;
  uploading: { id: string } | null;
}

const BACKOFF = [5, 15, 30, 60, 120, 300].map((s) => s * 1000);
const PERIOD_MS = 60_000;
const backoff = (attempts: number) => BACKOFF[Math.min(attempts, BACKOFF.length - 1)] * (0.8 + Math.random() * 0.4);

export class SyncEngine {
  state: SyncState = {
    reachable: null, syncing: false, sessionExpired: false, lastSyncAt: null, lastError: null,
    pendingRecords: 0, failedRecords: 0, conflicts: 0, pendingPhotos: 0, failedPhotos: 0, uploading: null,
  };
  private listeners = new Set<(s: SyncState) => void>();
  private timer: number | null = null;
  private debounce: number | null = null;
  private again = false;
  private stopped = false;
  private bc: BroadcastChannel | null = null;
  onRemoteChange: (keys: string[]) => void = () => {};
  onSessionExpired: () => void = () => {};

  constructor(private store: Store, private local: UserDB, private userId: string) {}

  subscribe(fn: (s: SyncState) => void) {
    this.listeners.add(fn);
    fn(this.state);
    return () => this.listeners.delete(fn);
  }
  private emit(patch: Partial<SyncState> = {}) {
    Object.assign(this.state, patch);
    this.listeners.forEach((l) => l(this.state));
  }

  async start() {
    this.stopped = false;
    this.state.lastSyncAt = await this.local.getMeta<number | null>('lastSyncAt', null);
    await this.refreshCounts();
    this.store.onCommit(() => {
      this.refreshCounts();
      this.schedule(1500);
      this.bc?.postMessage({ type: 'committed' });
    });
    addEventListener('online', this.onWake);
    // F-6: show "Offline" the moment the device loses network, not at the next failed sync.
    addEventListener('offline', () => this.emit({ reachable: false, lastError: null }));
    if (!navigator.onLine) this.emit({ reachable: false, lastError: null });
    document.addEventListener('visibilitychange', this.onVisible);
    addEventListener('focus', this.onWake);
    try {
      this.bc = new BroadcastChannel(`vhgqc-${this.userId}`);
      this.bc.onmessage = (e) => {
        if (e.data?.type === 'pulled' || e.data?.type === 'committed') this.onRemoteChange(e.data.keys ?? []);
      };
    } catch { /* old Safari: single-tab only */ }
    this.timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') this.sync();
    }, PERIOD_MS);
    this.sync();
  }

  stop() {
    this.stopped = true;
    if (this.timer) clearInterval(this.timer);
    removeEventListener('online', this.onWake);
    removeEventListener('focus', this.onWake);
    document.removeEventListener('visibilitychange', this.onVisible);
    this.bc?.close();
  }

  private onWake = () => this.schedule(300);
  private onVisible = () => {
    if (document.visibilityState === 'visible') this.schedule(300);
    else this.store.commit(); // flush typing before the OS may suspend the tab
  };

  schedule(ms: number) {
    if (this.debounce) clearTimeout(this.debounce);
    this.debounce = window.setTimeout(() => this.sync(), ms);
  }

  /** Run one sync cycle (coalesces concurrent requests). */
  async sync(opts: { manual?: boolean } = {}): Promise<void> {
    if (this.stopped || this.state.sessionExpired) return;
    if (this.state.syncing) {
      this.again = true;
      return;
    }
    const run = async () => {
      this.emit({ syncing: true, lastError: null });
      try {
        await this.store.commit();
        if (opts.manual) await this.resetBackoff();
        await this.push();
        await this.uploadAttachments();
        await this.pull();
        await this.evictUploadedBlobs();
        const now = Date.now();
        await this.local.setMeta('lastSyncAt', now);
        this.emit({ reachable: true, lastSyncAt: now });
      } catch (e) {
        this.handleError(e);
      } finally {
        await this.refreshCounts();
        this.emit({ syncing: false, uploading: null });
      }
    };
    if ('locks' in navigator) {
      await navigator.locks.request(`vhgqc-sync-${this.userId}`, { ifAvailable: true }, async (lock) => {
        if (lock) await run();
      });
    } else await run();
    if (this.again) {
      this.again = false;
      this.schedule(200);
    }
  }

  private handleError(e: unknown) {
    if (e instanceof ApiError) {
      if (e.kind === 'auth') {
        this.emit({ sessionExpired: true, lastError: 'Phiên đăng nhập hết hạn — đăng nhập lại để đồng bộ. Dữ liệu vẫn được lưu trên máy.' });
        this.onSessionExpired();
        return;
      }
      if (e.kind === 'network') {
        this.emit({ reachable: false, lastError: null });
        return;
      }
      this.emit({ reachable: true, lastError: e.message });
      return;
    }
    console.error('[sync]', e);
    this.emit({ lastError: 'Lỗi đồng bộ: ' + ((e as Error)?.message ?? e) });
  }

  private async resetBackoff() {
    await this.local.outbox.where('status').equals('pending').modify({ nextAttemptAt: 0 });
    await this.local.attachments.where('status').equals('pending_upload').modify({ nextAttemptAt: 0 });
  }

  // ───────────────────────── PUSH ─────────────────────────
  private async push() {
    for (let round = 0; round < 20; round++) {
      const now = Date.now();
      const all = await this.local.outbox.orderBy('seq').toArray();
      // Per record, only the oldest entry may be sent (ordering); skip records blocked by failed/conflict.
      const blocked = new Set<string>();
      const batch: OutboxRow[] = [];
      for (const e of all) {
        if (blocked.has(e.key)) continue;
        blocked.add(e.key);
        if (e.status !== 'pending' || e.nextAttemptAt > now) continue;
        batch.push(e);
        if (batch.length >= 50) break;
      }
      if (!batch.length) return;
      await this.local.outbox.bulkPut(batch.map((e) => ({ ...e, sent: 1 as const, attempts: e.attempts + 1 })));
      let res: { results: MutationResult[] };
      try {
        res = await api('/api/v1/sync/push', {
          body: {
            mutations: batch.map((e) => ({
              mutationId: e.mutationId, collection: e.collection, id: e.id, op: e.op, baseVersion: e.baseVersion,
              fields: e.op === 'upsert' ? e.fields : undefined, data: e.op === 'upsert' ? e.data : undefined,
            })),
          },
          timeoutMs: 45000,
        });
      } catch (err) {
        if (err instanceof ApiError && !err.transient && err.kind !== 'auth') {
          // whole batch rejected (e.g. payload validation) — mark individually failed
          for (const e of batch) await this.local.outbox.update(e.seq!, { status: 'failed', lastError: err.message });
          return;
        }
        for (const e of batch) await this.local.outbox.update(e.seq!, { nextAttemptAt: Date.now() + backoff(e.attempts) });
        throw err;
      }
      this.emit({ reachable: true });
      const changedKeys: string[] = [];
      for (let i = 0; i < batch.length; i++) {
        const e = batch[i], r = res.results[i];
        if (!r || r.mutationId !== e.mutationId) continue;
        if (r.status === 'applied') {
          await this.local.outbox.delete(e.seq!);
          this.store.setVersion(e.key, r.version);
          // Rebase our later queued edits of the same record onto the new server version.
          await this.local.outbox.where('key').equals(e.key).modify((x) => { x.baseVersion = r.version; });
          const rest = await this.local.outbox.where('key').equals(e.key).count();
          if (rest === 0) {
            const changed = await this.store.applyServer(e.collection, e.id, r.version, r.deleted ? null : r.data, { force: true });
            if (changed) changedKeys.push(e.key);
          } else {
            const rec = await this.local.records.get(e.key);
            if (rec) await this.local.records.update(e.key, { version: r.version });
          }
        } else if (r.status === 'conflict') {
          await this.local.outbox.update(e.seq!, { status: 'conflict', lastError: `Xung đột: ${r.fields.join(', ')}` });
          await this.local.conflicts.put({
            id: r.conflictId, key: e.key, collection: e.collection, entityId: e.id, fields: r.fields, local: e.data,
            server: r.serverData, serverVersion: r.serverVersion, serverDeleted: r.serverDeleted, createdAt: Date.now(),
          });
        } else {
          await this.local.outbox.update(e.seq!, { status: 'failed', lastError: r.message });
        }
      }
      if (changedKeys.length) this.notifyChanged(changedKeys);
    }
  }

  // ───────────────────────── UPLOADS ─────────────────────────
  private async uploadAttachments() {
    const now = Date.now();
    const rows = await this.local.attachments.where('status').anyOf('pending_upload', 'uploading').toArray();
    const refs = this.store.attRefs;
    const pendingKeys = new Set((await this.local.outbox.toArray()).map((e) => e.key));
    const queue = rows
      .filter((a) => a.nextAttemptAt <= now)
      .filter((a) => refs.has(a.id))
      // record must exist on the server first (its create mutation pushed)
      .filter((a) => {
        const r = refs.get(a.id)!;
        return this.store.getVersion(`${r.collection}:${r.id}`) > 0 || !pendingKeys.has(`${r.collection}:${r.id}`);
      })
      .sort((a, b) => a.createdAt - b.createdAt);
    let fatal: unknown = null;
    const worker = async () => {
      while (queue.length && !fatal) {
        const a = queue.shift()!;
        try {
          await this.uploadOne(a);
        } catch (e) {
          if (e instanceof ApiError && (e.kind === 'auth' || e.kind === 'network')) fatal = e;
        }
      }
    };
    await Promise.all([worker(), worker()]); // max 2 concurrent uploads
    if (fatal) throw fatal;
  }

  private async uploadOne(a: AttRow) {
    const ref = this.store.attRefs.get(a.id);
    if (!ref || !a.blob) return;
    this.emit({ uploading: { id: a.id } });
    await this.local.attachments.update(a.id, { status: 'uploading', attempts: a.attempts + 1 });
    const form = new FormData();
    form.append('entityType', ref.collection);
    form.append('entityId', ref.id);
    form.append('checksum', a.checksum);
    form.append('file', a.blob, `${a.id}.${a.mime === 'image/png' ? 'png' : a.mime === 'image/webp' ? 'webp' : 'jpg'}`);
    try {
      await api(`/api/v1/attachments/${a.id}`, { method: 'PUT', form, timeoutMs: 120000 });
      await this.local.attachments.update(a.id, { status: 'uploaded', uploadedAt: Date.now(), lastError: undefined, entity: ref });
    } catch (e) {
      const err = e instanceof ApiError ? e : new ApiError('network', 0, 'network', String(e));
      if (err.code === 'entity_missing' || err.transient || err.kind === 'auth') {
        await this.local.attachments.update(a.id, { status: 'pending_upload', nextAttemptAt: Date.now() + backoff(a.attempts), lastError: err.kind === 'network' ? undefined : err.message });
      } else if (err.code === 'checksum_mismatch' && a.attempts < 3) {
        await this.local.attachments.update(a.id, { status: 'pending_upload', nextAttemptAt: Date.now() + 2000, lastError: err.message });
      } else {
        // validation / permission: needs user action, no infinite retry
        await this.local.attachments.update(a.id, { status: 'failed', lastError: err.message });
      }
      throw err;
    }
  }

  // ───────────────────────── PULL ─────────────────────────
  private async pull() {
    let cursor = await this.local.getMeta<string>('cursor', '0');
    const prevScope = await this.local.getMeta<string | null>('scopeKey', null);
    let full = cursor === '0';
    const seen = new Map<string, Set<string>>();
    const changedKeys: string[] = [];
    for (let page = 0; page < 500; page++) {
      const r = await api<{ changes: { collection: string; id: string; version: number; deleted: boolean; data: Json | null }[]; cursor: string; hasMore: boolean; scopeKey: string }>(
        `/api/v1/sync/pull?cursor=${cursor}&limit=500`, { timeoutMs: 45000 });
      if (page === 0 && !full && prevScope && r.scopeKey !== prevScope) {
        // Visible scope changed (new assignment, permission change…): full resync + prune.
        cursor = '0';
        full = true;
        await this.local.setMeta('cursor', '0');
        page = -1;
        continue;
      }
      for (const c of r.changes) {
        if (full && !c.deleted) {
          if (!seen.has(c.collection)) seen.set(c.collection, new Set());
          seen.get(c.collection)!.add(c.id);
        }
        const changed = await this.store.applyServer(c.collection as Coll, c.id, c.version, c.deleted ? null : c.data);
        if (changed) changedKeys.push(`${c.collection}:${c.id}`);
      }
      cursor = r.cursor;
      await this.local.setMeta('cursor', cursor);
      await this.local.setMeta('scopeKey', r.scopeKey);
      if (!r.hasMore) break;
    }
    if (full) {
      for (const c of ['inspections', 'ncrs', 'capas', 'loads', 'notifications', 'shipExceptions', 'pos', 'users']) if (!seen.has(c)) seen.set(c, new Set());
      if (await this.store.prune(seen)) changedKeys.push('*');
    }
    if (changedKeys.length) this.notifyChanged(changedKeys);
  }

  /**
   * Free device space: drop the full-size Blob of photos uploaded > 7 days ago, but only
   * after re-confirming with the server that the file exists with the same checksum.
   * Thumbnails stay for offline lists; unsynced photos are never touched.
   */
  private async evictUploadedBlobs() {
    const cutoff = Date.now() - 7 * 86400_000;
    const rows = (await this.local.attachments.where('status').equals('uploaded').toArray())
      .filter((a) => a.blob && (a.uploadedAt ?? 0) < cutoff)
      .slice(0, 20);
    for (const a of rows) {
      try {
        const r = await api<{ attachment: { status: string; checksum: string | null } }>(`/api/v1/attachments/${a.id}`);
        if (r.attachment.status === 'uploaded' && r.attachment.checksum === a.checksum) await this.local.attachments.update(a.id, { blob: null });
      } catch {
        return; // offline or not confirmed → keep the local copy
      }
    }
  }

  private notifyChanged(keys: string[]) {
    this.onRemoteChange(keys);
    this.bc?.postMessage({ type: 'pulled', keys });
  }

  async forceFullResync() {
    await this.local.setMeta('cursor', '0');
    await this.sync({ manual: true });
  }

  async refreshCounts() {
    const ob = await this.local.outbox.toArray();
    const atts = await this.local.attachments.where('status').anyOf('pending_upload', 'uploading', 'failed').toArray();
    const refs = this.store.attRefs;
    this.emit({
      pendingRecords: new Set(ob.filter((e) => e.status === 'pending').map((e) => e.key)).size,
      failedRecords: ob.filter((e) => e.status === 'failed').length,
      conflicts: await this.local.conflicts.count(),
      pendingPhotos: atts.filter((a) => a.status !== 'failed' && refs.has(a.id)).length,
      failedPhotos: atts.filter((a) => a.status === 'failed' && refs.has(a.id)).length,
    });
  }

  // ───────────────────────── user actions ─────────────────────────
  async retryRecord(seq: number) {
    await this.local.outbox.update(seq, { status: 'pending', nextAttemptAt: 0, mutationId: uuid(), sent: 0 });
    await this.sync({ manual: true });
  }

  /** Discard a failed local change: restore the server version of the record. */
  async discardRecord(seq: number) {
    const e = await this.local.outbox.get(seq);
    if (!e) return;
    await this.local.outbox.where('key').equals(e.key).delete();
    await this.local.setMeta('cursor', '0'); // re-fetch authoritative server copy
    await this.store.applyServer(e.collection, e.id, 0, null, { force: true });
    await this.sync({ manual: true });
  }

  async retryPhoto(id: string) {
    await this.local.attachments.update(id, { status: 'pending_upload', nextAttemptAt: 0, attempts: 0 });
    await this.sync({ manual: true });
  }

  async resolveConflict(conflictId: string, choice: 'keep_local' | 'keep_server') {
    const c = await this.local.conflicts.get(conflictId);
    if (!c) return;
    const entries = await this.local.outbox.where('key').equals(c.key).sortBy('seq');
    if (choice === 'keep_local' && c.local && !c.serverDeleted) {
      // Re-apply our version on top of the latest server version (explicit, audited overwrite).
      const head = entries[0];
      if (head) {
        await this.local.outbox.update(head.seq!, {
          status: 'pending', baseVersion: c.serverVersion, mutationId: uuid(), sent: 0, nextAttemptAt: 0, lastError: undefined,
          fields: [...new Set([...(head.fields ?? []), ...c.fields.filter((f) => !f.startsWith('*'))])],
        });
      }
      this.store.setVersion(c.key, c.serverVersion);
    } else {
      // Take the server copy. Local photos stay in the device store (orphaned, exportable) — never deleted here.
      await this.local.outbox.where('key').equals(c.key).delete();
      await this.store.applyServer(c.collection, c.entityId, c.serverVersion, c.serverDeleted ? null : c.server, { force: true });
      this.notifyChanged([c.key]);
    }
    await this.local.conflicts.delete(conflictId);
    api(`/api/v1/sync/conflicts/${conflictId}/resolve`, { body: { resolution: choice } }).catch(() => undefined);
    await this.sync({ manual: true });
  }
}
