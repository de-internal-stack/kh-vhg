#!/usr/bin/env sh
# Backup encryption helpers (VULN-11). Hybrid public-key encryption with plain openssl:
#   - a fresh random 256-bit key per backup encrypts the archive (AES-256-CBC + PBKDF2, then an
#     HMAC-SHA256 over the ciphertext so tampering is detected before anything is decrypted);
#   - that key is wrapped with the RSA public key (OAEP-SHA256).
# The server only holds the PUBLIC key, so a stolen server/backup disk cannot decrypt backups.
# The PRIVATE key lives offline (password-protected) and is only needed to restore.
#
#   sh deploy/scripts/backup-crypto.sh keygen  <dir>                # create backup-key.pem (private, encrypted) + backup-pub.pem
#   sh deploy/scripts/backup-crypto.sh encrypt <backup-folder> <pub.pem>  → <folder>.tar.gz.enc + .key.enc + .mac, folder removed
#   sh deploy/scripts/backup-crypto.sh decrypt <file.tar.gz.enc> <key.pem> <out-dir>
set -eu

cmd="${1:?usage: backup-crypto.sh keygen|encrypt|decrypt ...}"
case "$cmd" in
  keygen)
    out="${2:?output dir}"; mkdir -p "$out"
    echo "Choose a strong passphrase for the PRIVATE key (store it in the password manager)."
    openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:4096 -aes-256-cbc -out "$out/backup-key.pem"
    openssl pkey -in "$out/backup-key.pem" -pubout -out "$out/backup-pub.pem"
    chmod 600 "$out/backup-key.pem"
    echo "Created $out/backup-pub.pem (copy to the server, set BACKUP_PUBLIC_KEY) and $out/backup-key.pem (keep OFFLINE)."
    ;;
  encrypt)
    dir="${2:?backup folder}"; pub="${3:?public key}"
    base="${dir%/}"
    [ -r "$pub" ] || { echo "public key not readable: $pub" >&2; exit 1; }
    umask 077
    # Never leave a half-written encrypted set behind (the plaintext folder is kept on failure).
    trap 'rm -f "$base.tar.gz" "$base.tar.gz.enc" "$base.key.enc" "$base.mac"' EXIT
    openssl pkey -pubin -in "$pub" -noout
    # Archive to a file first (no pipe: a failing tar must abort before the plaintext is removed),
    # then verify the archive is complete before encrypting it.
    tar -C "$(dirname "$base")" -czf "$base.tar.gz" "$(basename "$base")"
    want=$(find "$base" -type f | wc -l)
    got=$(tar -tzf "$base.tar.gz" | grep -vc '/$')
    [ "$want" -eq "$got" ] || { echo "archive incomplete ($got/$want files) — plaintext kept" >&2; exit 3; }
    key=$(openssl rand -hex 32)
    # Key via environment, not argv (argv is visible to other local users in ps).
    BK_KEY="$key" openssl enc -aes-256-cbc -pbkdf2 -iter 200000 -salt -pass env:BK_KEY -in "$base.tar.gz" -out "$base.tar.gz.enc"
    rm -f "$base.tar.gz"
    printf '%s' "$key" | openssl pkeyutl -encrypt -pubin -inkey "$pub" \
      -pkeyopt rsa_padding_mode:oaep -pkeyopt rsa_oaep_md:sha256 -out "$base.key.enc"
    openssl dgst -sha256 -mac HMAC -macopt "hexkey:$key" -r "$base.tar.gz.enc" | cut -d' ' -f1 > "$base.mac"
    key=""
    trap - EXIT
    rm -rf "$base"
    echo "encrypted → $base.tar.gz.enc (+ .key.enc, .mac)"
    ;;
  decrypt)
    enc="${2:?file.tar.gz.enc}"; priv="${3:?private key}"; out="${4:?output dir}"
    base="${enc%.tar.gz.enc}"
    key=$(openssl pkeyutl -decrypt -inkey "$priv" -pkeyopt rsa_padding_mode:oaep -pkeyopt rsa_oaep_md:sha256 -in "$base.key.enc")
    mac=$(openssl dgst -sha256 -mac HMAC -macopt "hexkey:$key" -r "$enc" | cut -d' ' -f1)
    [ "$mac" = "$(cat "$base.mac")" ] || { echo "INTEGRITY CHECK FAILED: backup was modified or is corrupt" >&2; exit 2; }
    mkdir -p "$out"
    BK_KEY="$key" openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -pass env:BK_KEY -in "$enc" -out "$out/.backup.tar.gz"
    tar -C "$out" -xzf "$out/.backup.tar.gz"
    rm -f "$out/.backup.tar.gz"
    key=""
    echo "decrypted into $out/$(basename "$base")"
    ;;
  *) echo "unknown command: $cmd" >&2; exit 1 ;;
esac
