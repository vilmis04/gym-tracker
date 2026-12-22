#!/bin/sh
# Restores a dump of backup.sh next to the running database, and puts it in
# its place only when told to (E10-T07; docs/deployment.md → Restore), inside
# the `db` container:
#
#   sh /backups/restore.sh load [dump]   # default: the newest in /backups
#   sh /backups/restore.sh swap          # the restored database takes over
#   sh /backups/restore.sh drop          # ends a rehearsal
#
# `load` touches nothing the app uses. It prints every table's rows, restored
# and current, and the ids of accounts that were deleted since the dump, which
# must be deleted again before the swap: `./app account:delete <ids>`.
# `swap` keeps the replaced database under another name.
#
# Optional: BACKUP_DIRECTORY. POSIX sh, for the image's BusyBox.
set -eu

: "${POSTGRES_USER:?run this inside the db container}"
: "${POSTGRES_DB:?run this inside the db container}"
BACKUP_DIRECTORY="${BACKUP_DIRECTORY:-/backups}"
restored="${POSTGRES_DB}_restored"

# No "does not exist, skipping" where that is fine.
export PGOPTIONS="--client-min-messages=warning"

run_sql() {
  database="$1"
  shift
  psql --username="$POSTGRES_USER" --dbname="$database" --no-psqlrc --quiet \
    --tuples-only --no-align --field-separator=' ' --set=ON_ERROR_STOP=1 "$@"
}

has_database() {
  [ "$(run_sql postgres --command="select count(*) from pg_database where datname = '$1'")" = 1 ]
}

require_restored() {
  if ! has_database "$restored"; then
    echo "ERROR: there is no $restored. Run \`load\` first." >&2
    exit 1
  fi
}

count_rows() {
  run_sql "$1" --command="
    select relation.relname, (xpath('/row/count/text()',
      query_to_xml(format('select count(*) from %I', relation.relname), false, true, '')))[1]
    from pg_class as relation
    where relation.relkind = 'r' and relation.relnamespace = 'public'::regnamespace
    order by relation.relname"
}

list_user_ids() {
  if [ -n "$(run_sql "$1" --command="select to_regclass('public.users')")" ]; then
    run_sql "$1" --command="select id from users order by id"
  fi
}

load() {
  dump="${1:-$(find "$BACKUP_DIRECTORY" -name 'gym_tracker-*.dump' -type f | sort | tail -n 1)}"
  if [ ! -f "$dump" ]; then
    echo "ERROR: no dump${dump:+ at $dump} in $BACKUP_DIRECTORY." >&2
    exit 1
  fi

  echo "Restoring $dump into $restored"
  run_sql postgres --command="drop database if exists \"$restored\" with (force)" \
    --command="create database \"$restored\" template template0"
  pg_restore --username="$POSTGRES_USER" --dbname="$restored" --no-owner --exit-on-error "$dump"
  run_sql "$restored" --command="analyze"

  scratch="$(mktemp -d)"
  trap 'rm -rf "$scratch"' EXIT
  count_rows "$POSTGRES_DB" >"$scratch/current-rows"
  count_rows "$restored" >"$scratch/restored-rows"
  echo
  awk 'BEGIN { printf "%-28s %10s %10s\n", "table", "restored", "current" }
    NR == FNR { current[$1] = $2; next }
    { printf "%-28s %10s %10s\n", $1, $2, ($1 in current) ? current[$1] : "-" }' \
    "$scratch/current-rows" "$scratch/restored-rows"

  list_user_ids "$POSTGRES_DB" >"$scratch/current-ids"
  list_user_ids "$restored" >"$scratch/restored-ids"
  echo
  if [ ! -s "$scratch/current-ids" ]; then
    echo "The current database has no accounts, so it can't tell which were deleted since the dump."
    return
  fi
  # Ids are never reused: one that is gone from the current database was deleted.
  deleted_ids="$(awk 'NR == FNR { current[$1]; next } !($1 in current)' \
    "$scratch/current-ids" "$scratch/restored-ids" | tr '\n' ' ')"
  echo "Accounts deleted since the dump: ${deleted_ids:-none}"
}

swap() {
  require_restored
  replaced="${POSTGRES_DB}_replaced_$(date -u +%Y%m%d%H%M%S)"
  # Nobody can connect between the disconnect and the rename, and both renames
  # happen or neither.
  run_sql postgres \
    --command="alter database \"$POSTGRES_DB\" allow_connections false" \
    --command="select count(pg_terminate_backend(pid)) from pg_stat_activity where datname in ('$POSTGRES_DB', '$restored')" \
    --command="begin; alter database \"$POSTGRES_DB\" rename to \"$replaced\"; alter database \"$restored\" rename to \"$POSTGRES_DB\"; commit" >/dev/null ||
    {
      run_sql postgres --command="alter database \"$POSTGRES_DB\" allow_connections true"
      echo "ERROR: nothing was swapped; $POSTGRES_DB is as it was." >&2
      exit 1
    }
  run_sql postgres --command="alter database \"$replaced\" allow_connections true"
  echo "$POSTGRES_DB is now the restored database. The one before is $replaced; once it isn't needed:"
  echo "  dropdb --username=$POSTGRES_USER $replaced"
}

drop() {
  require_restored
  run_sql postgres --command="drop database \"$restored\" with (force)"
  echo "Dropped $restored."
}

case "${1:-}" in
  load) load "${2:-}" ;;
  swap) swap ;;
  drop) drop ;;
  *)
    echo "Usage: $0 load [dump] | swap | drop" >&2
    exit 2
    ;;
esac
