#!/usr/bin/env sh
# Restore database + photos from a backup folder created by backup.sh.
# DESTRUCTIVE for the target environment: replaces current data. Asks for confirmation.
# Usage: sh deploy/scripts/restore.sh /var/backups/vhgqc/20261117T020000Z[.tar.gz.enc]
#   Encrypted backups need the OFFLINE private key: BACKUP_PRIVATE_KEY=/path/backup-key.pem (asks for its passphrase).
set -eu
export MSYS_NO_PATHCONV=1   # Git Bash on Windows: do not rewrite container paths
SRC="${1:?usage: restore.sh <backup-folder | backup.tar.gz.enc>}"
cd "$(dirname "$0")/../.."
case "$SRC" in
  *.tar.gz.enc)
    TMP=$(mktemp -d)
    trap 'rm -rf "$TMP"' EXIT
    sh deploy/scripts/backup-crypto.sh decrypt "$SRC" "${BACKUP_PRIVATE_KEY:?set BACKUP_PRIVATE_KEY to the offline private key}" "$TMP"
    SRC="$TMP/$(basename "${SRC%.tar.gz.enc}")"
    ;;
esac
. deploy/.env
COMPOSE="docker compose -f deploy/docker-compose.yml --env-file deploy/.env"
( cd "$SRC" && sha256sum -c SHA256SUMS )
printf "This REPLACES all data of %s with backup %s. Type RESTORE to continue: " "$APP_DOMAIN" "$SRC"
read -r ok
[ "$ok" = "RESTORE" ] || { echo "aborted"; exit 1; }

echo "1/3 stop API (no writes during restore)"
$COMPOSE stop api proxy

echo "2/3 database"
$COMPOSE exec -T postgres psql -U vhgqc -d postgres -c "DROP DATABASE IF EXISTS vhgqc WITH (FORCE)" -c "CREATE DATABASE vhgqc OWNER vhgqc"
$COMPOSE exec -T postgres pg_restore -U vhgqc -d vhgqc --no-owner < "$SRC/db.dump"
# Grants are per-database: re-apply the least-privilege roles to the restored DB.
$COMPOSE run --rm --no-deps db-roles

echo "3/3 objects"
NET=$(docker inspect -f '{{range $k,$v := .NetworkSettings.Networks}}{{$k}}{{end}}' "$($COMPOSE ps -q postgres)")
docker run --rm --network "$NET" -v "$SRC:/backup:ro" \
  -e RCLONE_CONFIG_DST_TYPE=s3 -e RCLONE_CONFIG_DST_PROVIDER=Other \
  -e RCLONE_CONFIG_DST_ENDPOINT="${S3_ENDPOINT:-http://s3:8333}" \
  -e RCLONE_CONFIG_DST_ACCESS_KEY_ID="$S3_ACCESS_KEY" -e RCLONE_CONFIG_DST_SECRET_ACCESS_KEY="$S3_SECRET_KEY" \
  rclone/rclone:1.68.2@sha256:74c51b8817e5431bd6d7ed27cb2a50d8ee78d77f6807b72a41ef6f898845942b sync /backup/objects "dst:${S3_BUCKET:-vhgqc-attachments}"

$COMPOSE up -d api proxy
echo "done. Verify with: sh deploy/scripts/verify-restore.sh"
