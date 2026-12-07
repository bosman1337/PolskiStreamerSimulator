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
#   --label NAME        put NAME in the file name: pss-<stack>-NAME-<timestamp>.dump
#                       (restore-db.sh uses "prerestore")
#
# Exit codes: 0 done; 1 failure (no new file is left behind); 2 wrong usage;
#             75 another backup of this stack is running.
set -euo pipefail

stack=""
backup_dir="${PSS_BACKUP_DIR:-}"
keep_days=14
label=""

log() { echo "[backup] $*"; }
fail() { echo "[backup] ERROR: $*" >&2; }
usage() { sed -n '2,/^set -euo/p' "$0" | sed '$d' | sed 's/^# \{0,1\}//' >&2; }

while [ "$#" -gt 0 ]; do
  case "$1" in
    --stack) stack="${2:?--stack needs a value}"; shift 2 ;;
    --backup-dir) backup_dir="${2:?--backup-dir needs a value}"; shift 2 ;;
    --keep-days) keep_days="${2:?--keep-days needs a value}"; shift 2 ;;
    --label) label="${2:?--label needs a value}"; shift 2 ;;
    -h|--help) usage; exit 0 ;;
    *) fail "unknown option: $1"; usage; exit 2 ;;
  esac
done

[[ "$stack" =~ ^(dev|prod)$ ]] || { fail "--stack must be dev or prod"; usage; exit 2; }
[[ "$keep_days" =~ ^[1-9][0-9]{0,3}$ ]] || { fail "--keep-days must be a positive number"; exit 2; }
[ -z "$label" ] || [[ "$label" =~ ^[a-z0-9-]{1,32}$ ]] || { fail "--label may have only a-z, 0-9 and -"; exit 2; }
[ -n "$backup_dir" ] || backup_dir="/srv/pss/backups/$stack"

command -v flock >/dev/null 2>&1 || { fail "flock (util-linux) is required"; exit 1; }
docker info >/dev/null 2>&1 || { fail "cannot talk to Docker"; exit 1; }

postgres="$(docker ps --quiet \
  --filter "label=com.docker.compose.project=pss-${stack}" \
  --filter "label=com.docker.compose.service=postgres" | head -n 1)"
[ -n "$postgres" ] || { fail "no running PostgreSQL container for stack ${stack} (project pss-${stack})"; exit 1; }

umask 077
mkdir -p "$backup_dir"
chmod 700 "$backup_dir"

# One backup per stack at a time.
exec 9>"$backup_dir/.backup.lock"
flock --nonblock 9 || { fail "another backup of this stack is running"; exit 75; }

name="pss-${stack}-${label:+${label}-}$(date -u +%Y%m%dT%H%M%SZ).dump"
partial="$backup_dir/.${name}.partial"
trap 'rm -f "$partial"' EXIT

log "dumping the ${stack} database to ${backup_dir}/${name}"
# The user and database name come from the container's own environment.
docker exec "$postgres" sh -c \
  'exec pg_dump --username="$POSTGRES_USER" --dbname="$POSTGRES_DB" --format=custom --no-owner' \
  > "$partial" || { fail "pg_dump failed"; exit 1; }
[ -s "$partial" ] || { fail "the dump is empty"; exit 1; }
docker exec -i "$postgres" pg_restore --list < "$partial" >/dev/null \
  || { fail "the dump is not a valid archive"; exit 1; }

chmod 600 "$partial"
mv "$partial" "$backup_dir/$name"
log "done: ${name} ($(wc -c < "$backup_dir/$name") bytes)"

# Retention: only after the new dump is in place.
find "$backup_dir" -maxdepth 1 -type f -name "pss-${stack}-*.dump" \
  -mmin "+$((keep_days * 1440))" -print -delete \
  | while read -r old; do log "deleted ${old##*/} (older than ${keep_days} days)"; done
