#!/bin/sh
# Restoring is destructive (replaces all current data), so this script only
# prints the exact command to run rather than executing it automatically.
# Usage: ./infra/backup/restore.sh <path-to-backup.sql.gz>
set -eu

BACKUP_FILE="${1:?Usage: restore.sh <path-to-backup.sql.gz>}"

echo "This will REPLACE all data in the studb database."
echo "Review it, then run this yourself from the project root:"
echo
echo "  gunzip -c '${BACKUP_FILE}' | docker compose exec -T studb psql -U postgres -d studb"
