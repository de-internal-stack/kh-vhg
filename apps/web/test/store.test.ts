import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach } from 'vitest';
import { UserDB } from '../src/core/localdb';
import { Store } from '../src/core/store';
import { newId } from '../src/core/ids';
import { chipText } from '../src/ui/sync-ui';

// legacy globals the store fills in place
(globalThis as Record<string, unknown>).USERS = [];
(globalThis as Record<string, unknown>).POS = [];

let n = 0;
async function fresh() {
  const db = new UserDB('t' + ++n);
  await db.open();
  const s = new Store(db);
  await s.load();
  return { db, s };
}

describe('Store (local-first)', () => {
  let db: UserDB, s: Store;
  beforeEach(async () => ({ db, s } = await fresh()));

  it('persists a new record and queues exactly one mutation with all fields', async () => {
    s.db.inspections.push({ id: 'INS-1', type: 'FIN', poId: 'PO-1', status: 'pending' });
    await s.commit();
    expect((await db.records.get('inspections:INS-1'))?.data.status).toBe('pending');
    const ob = await db.outbox.toArray();
    expect(ob).toHaveLength(1);
    expect(ob[0]).toMatchObject({ op: 'upsert', baseVersion: 0 });
    expect(ob[0].fields.sort()).toEqual(['id', 'poId', 'status', 'type']);
  });

  it('a commit without changes writes nothing', async () => {
    s.db.ncrs.push({ id: 'N1', status: 'open' });
    await s.commit();
    const info = await s.commit();
    expect(info.changedKeys).toEqual([]);
    expect(await db.outbox.count()).toBe(1);
  });

  it('coalesces repeated edits into the unsent entry and tracks changed fields', async () => {
    s.db.inspections.push({ id: 'INS-2', status: 'pending', note: '' });
    await s.commit();
    s.db.inspections[0].note = 'a';
    await s.commit();
    s.db.inspections[0].status = 'draft';
    await s.commit();
    const ob = await db.outbox.toArray();
    expect(ob).toHaveLength(1);
    expect(ob[0].data).toMatchObject({ note: 'a', status: 'draft' });
  });

  it('does not merge into an entry already sent (response unknown) — appends a new one', async () => {
    s.db.inspections.push({ id: 'INS-3', status: 'pending' });
    await s.commit();
    const [e] = await db.outbox.toArray();
    await db.outbox.update(e.seq!, { sent: 1 });
    s.db.inspections[0].status = 'draft';
    await s.commit();
    const ob = await db.outbox.orderBy('seq').toArray();
    expect(ob).toHaveLength(2);
    expect(ob[0].mutationId).toBe(e.mutationId); // retried with the same idempotency key
    expect(ob[1].fields).toEqual(['status']);
  });

  it('a record created and deleted offline sends nothing', async () => {
    s.db.capas.push({ id: 'C1', status: 'open' });
    await s.commit();
    s.db.capas.splice(0, 1);
    await s.commit();
    expect(await db.outbox.count()).toBe(0);
    expect(await db.records.count()).toBe(0);
  });

  it('deleting a synced record queues a delete', async () => {
    await s.applyServer('ncrs', 'N9', 3, { id: 'N9', status: 'open' });
    s.db.ncrs.splice(0, 1);
    await s.commit();
    const [e] = await db.outbox.toArray();
    expect(e).toMatchObject({ op: 'delete', baseVersion: 3 });
  });

  it('server changes never overwrite records with unsent local edits', async () => {
    await s.applyServer('inspections', 'INS-4', 1, { id: 'INS-4', note: 'server-1' });
    s.db.inspections[0].note = 'local';
    await s.commit();
    const changed = await s.applyServer('inspections', 'INS-4', 2, { id: 'INS-4', note: 'server-2' });
    expect(changed).toBe(false);
    expect(s.db.inspections[0].note).toBe('local');
  });

  it('applies server records and master data (users/POs) in place', async () => {
    await s.applyServer('users', 'qc1', 1, { id: 'qc1', name: 'D.Ly', role: 'qc' });
    await s.applyServer('pos', 'PO-1', 1, { id: 'PO-1', product: 'X', lines: [] });
    expect((globalThis as unknown as { USERS: unknown[] }).USERS).toHaveLength(1);
    expect((globalThis as unknown as { POS: unknown[] }).POS).toHaveLength(1);
    await s.applyServer('shipExceptions', 'PO-1', 1, { id: 'PO-1', reason: 'x' });
    expect(s.db.shipExceptions['PO-1']).toBeTruthy();
  });

  it('reload from IndexedDB restores the working copy (app restart)', async () => {
    s.db.inspections.push({ id: 'INS-5', photos: [{ url: '/files/11111111-1111-4111-8111-111111111111/full' }] });
    await s.commit();
    const s2 = new Store(db);
    await s2.load();
    expect(s2.db.inspections[0].id).toBe('INS-5');
    expect(s2.attRefs.get('11111111-1111-4111-8111-111111111111')).toEqual({ collection: 'inspections', id: 'INS-5' });
    expect(s2.findPhoto('/files/11111111-1111-4111-8111-111111111111/full')?.collection).toBe('inspections');
  });

  it('prune removes out-of-scope synced records but keeps unsynced ones', async () => {
    await s.applyServer('inspections', 'A', 1, { id: 'A' });
    await s.applyServer('inspections', 'B', 1, { id: 'B' });
    s.db.inspections.find((x) => x.id === 'B')!.note = 'mine';
    await s.commit();
    await s.prune(new Map([['inspections', new Set<string>()]]));
    expect(s.db.inspections.map((x) => x.id)).toEqual(['B']);
  });
});

describe('ids', () => {
  it('generates unique, readable codes', () => {
    const ids = new Set(Array.from({ length: 20000 }, () => newId('INS')));
    expect(ids.size).toBe(20000);
    expect([...ids][0]).toMatch(/^INS-\d{6}-[0-9A-Z]{8}$/);
  });
});

describe('sync chip text', () => {
  const base = { reachable: true, syncing: false, sessionExpired: false, lastSyncAt: 1, lastError: null, pendingRecords: 0, failedRecords: 0, conflicts: 0, pendingPhotos: 0, failedPhotos: 0, uploading: null };
  it('summarises offline backlog compactly', () => {
    expect(chipText({ ...base, reachable: false, pendingRecords: 3, pendingPhotos: 8 }).text).toBe('Offline · 3 phiếu · 8 ảnh chờ');
    expect(chipText(base).text).toBe('Đã đồng bộ');
    expect(chipText({ ...base, failedPhotos: 2 }).cls).toBe('err');
  });
});
