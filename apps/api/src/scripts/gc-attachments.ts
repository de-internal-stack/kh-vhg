/**
 * Orphan attachment GC. Run daily (cron / docker compose run --rm api npm run gc:attachments).
 *  - Uploaded attachments no longer referenced by their record for > RETENTION_DAYS → object
 *    deleted from storage, row soft-deleted (metadata kept for audit).
 *  - Attachments whose owning record was deleted (tombstoned) for > RETENTION_DAYS → same.
 * Never touches attachments that are still referenced. Dry run: GC_DRY_RUN=true.
 */
import { prisma } from '../db.js';
import { loadConfig } from '../config.js';
import { createStorage } from '../storage/index.js';
import { audit } from '../audit.js';

const RETENTION_DAYS = Number(process.env.GC_RETENTION_DAYS ?? 30);
const DRY = process.env.GC_DRY_RUN === 'true';

async function main() {
  const storage = createStorage(loadConfig());
  const cutoff = new Date(Date.now() - RETENTION_DAYS * 86400_000);
  const rows = await prisma.attachment.findMany({
    where: { deletedAt: null, unreferencedAt: { lt: cutoff } },
    take: 5000,
  });
  let removed = 0;
  for (const a of rows) {
    if (DRY) {
      console.log('[dry-run] would delete', a.id, a.objectKey);
      continue;
    }
    if (a.objectKey) await storage.delete(a.objectKey);
    if (a.thumbnailKey) await storage.delete(a.thumbnailKey);
    await prisma.attachment.update({ where: { id: a.id }, data: { deletedAt: new Date(), uploadStatus: 'deleted' } });
    removed++;
  }
  // Pending uploads that never completed (no object written) older than retention.
  const stale = await prisma.attachment.updateMany({
    where: { uploadStatus: 'pending', createdAt: { lt: cutoff }, deletedAt: null },
    data: DRY ? {} : { deletedAt: new Date(), uploadStatus: 'deleted' },
  });
  if (!DRY) await audit({ action: 'attachment.gc', detail: { removed, stalePending: stale.count, retentionDays: RETENTION_DAYS } });
  console.log(JSON.stringify({ candidates: rows.length, removed, stalePending: stale.count, dryRun: DRY }));
  await prisma.$disconnect();
}

main().catch(async (e) => {
  console.error(e);
  await prisma.$disconnect();
  process.exit(1);
});
