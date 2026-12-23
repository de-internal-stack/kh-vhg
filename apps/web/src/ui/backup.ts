/**
 * Export / restore of UNSYNCED local data (records in the outbox + their photos) as a JSON
 * file — a last-resort recovery path (e.g. before clearing the browser, or a device that
 * cannot reach the server). The file contains business data and photos: handle it as
 * confidential.
 */
import type { AttRow, OutboxRow, RecordRow, UserDB } from '../core/localdb';
import { uuid } from '../core/ids';

const blobToB64 = (b: Blob) => new Promise<string>((res, rej) => {
  const r = new FileReader();
  r.onload = () => res(String(r.result).split(',')[1] ?? '');
  r.onerror = () => rej(r.error);
  r.readAsDataURL(b);
});
const b64ToBlob = (s: string, type: string) => new Blob([Uint8Array.from(atob(s), (c) => c.charCodeAt(0))], { type });

export async function exportBackup(db: UserDB) {
  const outbox = await db.outbox.toArray();
  const keys = new Set(outbox.map((o) => o.key));
  const records = (await db.records.toArray()).filter((r) => keys.has(r.key));
  const atts = await db.attachments.where('status').noneOf(['uploaded']).toArray();
  const attachments = [];
  for (const a of atts) {
    attachments.push({ ...a, blob: a.blob ? await blobToB64(a.blob) : null, thumb: await blobToB64(a.thumb) });
  }
  const payload = { format: 'vhgqc-backup', version: 1, db: db.name, exportedAt: new Date().toISOString(), records, outbox, attachments };
  const blob = new Blob([JSON.stringify(payload)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `vhgqc-saoluu-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  toast(`Đã xuất ${records.length} bản ghi, ${attachments.length} ảnh. Tệp chứa dữ liệu nội bộ — không chia sẻ ra ngoài.`, 'success');
}

export async function importBackup(db: UserDB, file: File) {
  const j = JSON.parse(await file.text());
  if (j.format !== 'vhgqc-backup') throw new Error('Tệp không phải bản sao lưu VHG QC');
  if (j.db !== db.name) throw new Error('Bản sao lưu thuộc tài khoản khác');
  let nAtt = 0, nRec = 0;
  await db.transaction('rw', db.records, db.outbox, db.attachments, async () => {
    for (const a of j.attachments as (AttRow & { blob: string | null; thumb: string })[]) {
      if (await db.attachments.get(a.id)) continue;
      // Pentest PT-17: a backup file is untrusted input — photos come back only as image types.
      const mime = ['image/jpeg', 'image/png', 'image/webp'].includes(String(a.mime)) ? a.mime : 'image/jpeg';
      await db.attachments.put({ ...a, mime, blob: a.blob ? b64ToBlob(a.blob, mime) : null, thumb: b64ToBlob(a.thumb, 'image/jpeg'), status: 'pending_upload', nextAttemptAt: 0 });
      nAtt++;
    }
    for (const r of j.records as RecordRow[]) {
      if (await db.outbox.where('key').equals(r.key).count()) continue; // newer local edits win
      await db.records.put(r);
      const ob = (j.outbox as OutboxRow[]).filter((o) => o.key === r.key);
      for (const o of ob) {
        const { seq: _seq, ...rest } = o;
        await db.outbox.add({ ...rest, mutationId: uuid(), status: 'pending', sent: 0, nextAttemptAt: 0 });
      }
      nRec++;
    }
  });
  return { records: nRec, attachments: nAtt };
}
