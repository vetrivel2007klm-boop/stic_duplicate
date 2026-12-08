#!/bin/sh
# Dumps the whole database to a timestamped, gzipped file and prunes backups
# older than BACKUP_RETENTION_DAYS. Connection params come from the standard
# PG* env vars (PGHOST/PGUSER/PGPASSWORD/PGDATABASE), set by docker-compose.
set -eu

OUT_DIR="/backups"
TIMESTAMP=$(date +%Y%m%d_%H%M%S)
OUT_FILE="${OUT_DIR}/stic_${TIMESTAMP}.sql.gz"
RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-30}"

mkdir -p "$OUT_DIR"
pg_dump --no-owner --format=plain | gzip > "$OUT_FILE"
echo "backup written to $OUT_FILE"

find "$OUT_DIR" -name 'stic_*.sql.gz' -mtime "+${RETENTION_DAYS}" -delete
