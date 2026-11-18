#!/usr/bin/env sh
# Consistent backup of BOTH the database and the photo store.
# Order matters: database first, then objects. Photos are only deleted by the GC
# 30 days after they stop being referenced, so every photo referenced by the dump
# is present in the object copy taken right after it.
# Cron (daily 02:00): 0 2 * * * cd /opt/vhgqc && sh deploy/scripts/backup.sh >> /var/log/vhgqc-backup.log 2>&1
set -eu
export MSYS_NO_PATHCONV=1   # Git Bash on Windows: do not rewrite container paths
cd "$(dirname "$0")/../.."
. deploy/.env
COMPOSE="docker compose -f deploy/docker-compose.yml --env-file deploy/.env"
STAMP=$(date -u +%Y%m%dT%H%M%SZ)
DEST="${BACKUP_DIR:-/var/backups/vhgqc}/$STAMP"
mkdir -p "$DEST"

echo "[$STAMP] 1/3 PostgreSQL dump"
$COMPOSE exec -T postgres pg_dump -U vhgqc -d vhgqc -Fc --no-owner > "$DEST/db.dump"
$COMPOSE exec -T postgres pg_dump -U vhgqc -d vhgqc --schema-only > "$DEST/schema.sql"

echo "[$STAMP] 2/3 Object storage copy"
# The object store sits on the internal "data" network only.
NET=$(docker inspect -f '{{range $k,$v := .NetworkSettings.Networks}}{{$k}}{{end}}' "$($COMPOSE ps -q s3)")
docker run --rm --network "$NET" -v "$DEST:/backup" \
  -e RCLONE_CONFIG_SRC_TYPE=s3 -e RCLONE_CONFIG_SRC_PROVIDER=Other \
  -e RCLONE_CONFIG_SRC_ENDPOINT="${S3_ENDPOINT:-http://s3:8333}" \
  -e RCLONE_CONFIG_SRC_ACCESS_KEY_ID="$S3_ACCESS_KEY" -e RCLONE_CONFIG_SRC_SECRET_ACCESS_KEY="$S3_SECRET_KEY" \
  rclone/rclone:1.68.2 copy "src:${S3_BUCKET:-vhgqc-attachments}" /backup/objects --fast-list

echo "[$STAMP] 3/3 Config + manifest"
cp deploy/docker-compose.yml deploy/Caddyfile "$DEST/"
( cd "$DEST" && find objects -type f | wc -l > objects.count && sha256sum db.dump > SHA256SUMS )
echo "objects: $(cat "$DEST/objects.count")  db: $(du -h "$DEST/db.dump" | cut -f1)"

# Retention
find "${BACKUP_DIR:-/var/backups/vhgqc}" -mindepth 1 -maxdepth 1 -type d -mtime "+${BACKUP_RETENTION_DAYS:-30}" -exec rm -rf {} +
echo "[$STAMP] done → $DEST  (copy this folder off the server: rsync/rclone to another site)"
