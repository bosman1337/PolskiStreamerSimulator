#!/usr/bin/env bash
# Dumps the database of one stack (dev or prod) to a file OUTSIDE the container and
# deletes the dumps that are older than the retention (14 days by default).
#
#   scripts/backup-db.sh --stack prod
#
# How it works: `pg_dump` runs inside the PostgreSQL container of the stack
# (Compose project pss-<stack>), connects over the local socket as the container's own
# user and writes the dump in the custom format to stdout; the host writes it to
# <backup-dir>/pss-<stack>-<UTC timestamp>.dump with mode 600. So no password is
# needed, none is read from the .env file and none can reach the log or the process
# list. The dump is checked with `pg_restore --list` before it gets its final name; the
# old dumps are deleted only after a new one is complete, so a failed run never
# shrinks the set of good backups.
#
# Options:
#   --stack dev|prod    which stack to dump (required)
#   --backup-dir DIR    where the dumps go (default: $PSS_BACKUP_DIR, else
#                       /srv/pss/backups/<stack>); created with mode 700
#   --keep-days N       delete dumps older than N days (default: 14)
#   --keep-prerestore-days N
#                       the same for the safety dumps taken before a restore
#                       (pss-<stack>-prerestore-*.dump, default: 60): such a dump may
#                       be the only copy of the data from before a failed restore
#   --label NAME        put NAME in the file name: pss-<stack>-NAME-<timestamp>.dump
#                       (restore-db.sh uses "prerestore")
#
# One lock per backup directory (.backup.lock) is shared with restore-db.sh, so a backup
# cannot start while a restore of the same stack runs, and the other way round. Partial
# files (.pss-<stack>-*.partial) left by a killed run are removed at the start.
#
# Exit codes: 0 done; 1 failure (no new file is left behind); 2 wrong usage;
#             75 a backup or a restore of this stack is running.
set -euo pipefail

stack=""
backup_dir="${PSS_BACKUP_DIR:-}"
keep_days=14
keep_prerestore_days=60
label=""

log() { echo "[backup] $*"; }
fail() { echo "[backup] ERROR: $*" >&2; }
usage() { sed -n '2,/^set -euo/p' "$0" | sed '$d' | sed 's/^# \{0,1\}//' >&2; }

while [ "$#" -gt 0 ]; do
  case "$1" in
    --stack) stack="${2:?--stack needs a value}"; shift 2 ;;
    --backup-dir) backup_dir="${2:?--backup-dir needs a value}"; shift 2 ;;
    --keep-days) keep_days="${2:?--keep-days needs a value}"; shift 2 ;;
    --keep-prerestore-days) keep_prerestore_days="${2:?--keep-prerestore-days needs a value}"; shift 2 ;;
    --label) label="${2:?--label needs a value}"; shift 2 ;;
    -h|--help) usage; exit 0 ;;
    *) fail "unknown option: $1"; usage; exit 2 ;;
  esac
done

[[ "$stack" =~ ^(dev|prod)$ ]] || { fail "--stack must be dev or prod"; usage; exit 2; }
[[ "$keep_days" =~ ^[1-9][0-9]{0,3}$ ]] || { fail "--keep-days must be a positive number"; exit 2; }
[[ "$keep_prerestore_days" =~ ^[1-9][0-9]{0,3}$ ]] || { fail "--keep-prerestore-days must be a positive number"; exit 2; }
[ -z "$label" ] || [[ "$label" =~ ^[a-z0-9-]{1,32}$ ]] || { fail "--label may have only a-z, 0-9 and -"; exit 2; }
[ -n "$backup_dir" ] || backup_dir="/srv/pss/backups/$stack"

command -v flock >/dev/null 2>&1 || { fail "flock (util-linux) is required"; exit 1; }
docker info >/dev/null 2>&1 || { fail "cannot talk to Docker"; exit 1; }

postgres="$(docker ps --quiet \
  --filter "label=com.docker.compose.project=pss-${stack}" \
  --filter "label=com.docker.compose.service=postgres")"
[ -n "$postgres" ] || { fail "no running PostgreSQL container for stack ${stack} (project pss-${stack})"; exit 1; }
[ "$(printf '%s\n' "$postgres" | wc -l)" -eq 1 ] \
  || { fail "more than one PostgreSQL container matches stack ${stack}; refusing to guess which one to dump"; exit 1; }

umask 077
mkdir -p "$backup_dir"
chmod 700 "$backup_dir"

# One backup or restore per stack at a time. restore-db.sh takes this lock itself and
# then runs this script for the safety dump, telling it so with PSS_LOCK_HELD_BY_RESTORE
# (an internal variable; do not set it by hand).
if [ "${PSS_LOCK_HELD_BY_RESTORE:-}" != 1 ]; then
  exec 9>"$backup_dir/.backup.lock"
  flock --nonblock 9 || { fail "a backup or a restore of this stack is running"; exit 75; }
fi

# Under the lock no other run is writing, so every partial file is an orphan of a run
# that was killed (SIGKILL skips the trap below).
find "$backup_dir" -maxdepth 1 -type f -name ".pss-${stack}-*.partial" -print -delete \
  | while read -r orphan; do log "removed the leftover ${orphan##*/}"; done

name="pss-${stack}-${label:+${label}-}$(date -u +%Y%m%dT%H%M%SZ).dump"
partial="$backup_dir/.${name}.partial"
trap 'rm -f "$partial"' EXIT

log "dumping the ${stack} database to ${backup_dir}/${name}"
# The user and database name come from the container's own environment.
docker exec "$postgres" sh -c \
  'exec pg_dump --username="$POSTGRES_USER" --dbname="$POSTGRES_DB" --format=custom --no-owner' \
  > "$partial" || { fail "pg_dump failed"; exit 1; }
[ -s "$partial" ] || { fail "the dump is empty"; exit 1; }
listing="$(docker exec -i "$postgres" pg_restore --list < "$partial")" \
  || { fail "the dump is not a valid archive"; exit 1; }
# A database without the migrations table is not the application database (a first
# backup before the first migration is possible, so this is a warning, not an error).
grep -q 'TABLE public _prisma_migrations' <<<"$listing" \
  || echo "[backup] WARNING: the dump has no _prisma_migrations table (is the database migrated?)" >&2

chmod 600 "$partial"
mv "$partial" "$backup_dir/$name"
log "done: ${name} ($(wc -c < "$backup_dir/$name") bytes)"

# Retention: only after the new dump is in place. The safety dumps of restore-db.sh
# (prerestore) are kept longer than the daily ones.
find "$backup_dir" -maxdepth 1 -type f -name "pss-${stack}-*.dump" ! -name "pss-${stack}-prerestore-*" \
  -mmin "+$((keep_days * 1440))" -print -delete \
  | while read -r old; do log "deleted ${old##*/} (older than ${keep_days} days)"; done
find "$backup_dir" -maxdepth 1 -type f -name "pss-${stack}-prerestore-*.dump" \
  -mmin "+$((keep_prerestore_days * 1440))" -print -delete \
  | while read -r old; do log "deleted ${old##*/} (older than ${keep_prerestore_days} days)"; done
