#!/usr/bin/env sh
# Post-restore check: every uploaded attachment row in PostgreSQL has its object in storage.
set -eu
cd "$(dirname "$0")/../.."
COMPOSE="docker compose -f deploy/docker-compose.yml --env-file deploy/.env"
$COMPOSE exec -T api node -e '
const { PrismaClient } = require("@prisma/client");
import("./dist/storage/index.js").then(async ({ createStorage }) => {
  const { loadConfig } = await import("./dist/config.js");
  const st = createStorage(loadConfig()); const db = new PrismaClient();
  const rows = await db.attachment.findMany({ where: { uploadStatus: "uploaded", deletedAt: null } });
  let missing = 0;
  for (const a of rows) for (const k of [a.objectKey, a.thumbnailKey]) if (k && !(await st.exists(k))) { missing++; console.log("MISSING", a.id, k); }
  console.log(JSON.stringify({ attachments: rows.length, missingObjects: missing, inspections: await db.inspection.count() }));
  await db.$disconnect(); process.exit(missing ? 1 : 0);
});'
