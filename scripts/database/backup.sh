#!/bin/sh
# Dumps the production database into /backups (E10-T07), inside the `db`
# container, where Coolify's scheduled task runs it every night; Coolify then
# copies the volume off the server (docs/deployment.md → Database backups).
#
#   sh /backups/backup.sh
#
# A dump gets its name only once it is complete and readable, and old ones are
# deleted only after a new one is there, so a night that fails never costs a
# good dump. A failure exits non-zero, which Coolify reports.
#
# Without the rows of the framework's short-lived tables: nobody needs them
# after a restore, and `sessions` holds addresses and browsers, which the
# privacy policy says are deleted within hours. After a restore, whoever isn't
# remembered on their device signs in again.
#
# POSTGRES_USER and POSTGRES_DB are the container's own. Optional:
# BACKUP_DIRECTORY, BACKUP_RETENTION_DAYS (default 7; more are kept off the
# server). POSIX sh, for the image's BusyBox.
set -eu

: "${POSTGRES_USER:?run this inside the db container}"
: "${POSTGRES_DB:?run this inside the db container}"
BACKUP_DIRECTORY="${BACKUP_DIRECTORY:-/backups}"
BACKUP_RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-7}"

# Dumps hold personal data.
umask 077

dump="$BACKUP_DIRECTORY/gym_tracker-$(date -u +%Y-%m-%dT%H%M%SZ).dump"
partial="$dump.partial"
trap 'rm -f "$partial"' EXIT

pg_dump --username="$POSTGRES_USER" --format=custom --file="$partial" \
  --exclude-table-data=sessions --exclude-table-data='cache*' \
  --exclude-table-data='*jobs' --exclude-table-data=job_batches \
  "$POSTGRES_DB"
pg_restore --list "$partial" >/dev/null
mv "$partial" "$dump"
echo "Dumped $POSTGRES_DB to $dump ($(du -h "$dump" | cut -f1))"

# `-mtime +6` is "at least 7 whole days ago".
find "$BACKUP_DIRECTORY" -name 'gym_tracker-*.dump*' -type f \
  -mtime +"$((BACKUP_RETENTION_DAYS - 1))" -print -exec rm -f {} \; |
  sed 's/^/Deleted /'
