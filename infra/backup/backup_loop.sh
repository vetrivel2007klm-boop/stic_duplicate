#!/bin/sh
# Polls every 5 minutes and runs the nightly dump once when the container's
# local hour matches BACKUP_HOUR, then sleeps an hour to avoid re-triggering
# within the same hour. Deliberately avoids GNU-date-style "next occurrence"
# arithmetic since the postgres:alpine image only has busybox date — this is
# simpler and just as correct for a once-a-day job.
set -eu

BACKUP_HOUR="${BACKUP_HOUR:-2}"

# Invoked via `sh <script>` rather than relying on the execute bit, since
# /scripts is intentionally mounted read-only (chmod would fail on it).
while true; do
	current_hour=$(date +%H | sed 's/^0//')
	if [ "${current_hour:-0}" = "$BACKUP_HOUR" ]; then
		sh /scripts/pg_dump_nightly.sh || echo "backup run failed, will retry tomorrow"
		sleep 3600
	fi
	sleep 300
done
