#!/usr/bin/env bash
# Restores the database of one stack (dev or prod) from a dump made by backup-db.sh.
# ALL data in the target database is replaced.
#
#   scripts/restore-db.sh --stack dev --file /srv/pss/backups/dev/pss-dev-<time>.dump
#   scripts/restore-db.sh --copy-prod-to-dev          # newest production dump into dev
#
# Order: the dump is checked (pg_restore --list), you confirm, a safety dump of the
# CURRENT database is taken (file name has "prerestore"), the API of the stack is
# stopped, the database is dropped and created again, the dump is loaded and the API is
# started again and must become healthy. When a step after the safety dump fails, the API
# stays stopped and the safety dump is named in the message, so nothing is lost.
# No password is used: everything runs inside the PostgreSQL container over its local
# socket, the dump is passed on its standard input.
#
# Options:
#   --stack dev|prod        target stack (required unless --copy-prod-to-dev)
#   --file FILE             the dump to load
#   --copy-prod-to-dev      take the newest production dump (pss-prod-<time>.dump from
#                           --prod-backup-dir) and load it into dev. Production is only read.
#   --prod-backup-dir DIR   default: $PSS_PROD_BACKUP_DIR, else /srv/pss/backups/prod
#   --backup-dir DIR        where the safety dump of the target goes (as in backup-db.sh)
#   --yes, -y               do not ask; without it a terminal is needed and you type "yes"
#   --allow-prod            needed to restore INTO the production stack
#
# Copy production to dev only when dev is on the same schema version as production or
# newer: the next deploy to dev applies the missing migrations, but an older dev API
# cannot work on a newer schema.
#
# Exit codes: 0 done; 1 failure or not confirmed (without a terminal and without
#             --yes nothing is deleted); 2 wrong usage; 75 another restore is running.
set -euo pipefail

stack=""
file=""
copy_prod=0
prod_dir="${PSS_PROD_BACKUP_DIR:-/srv/pss/backups/prod}"
backup_dir=""
assume_yes=0
allow_prod=0

log() { echo "[restore] $*"; }
fail() { echo "[restore] ERROR: $*" >&2; }
usage() { sed -n '2,/^set -euo/p' "$0" | sed '$d' | sed 's/^# \{0,1\}//' >&2; }

while [ "$#" -gt 0 ]; do
  case "$1" in
    --stack) stack="${2:?--stack needs a value}"; shift 2 ;;
    --file) file="${2:?--file needs a value}"; shift 2 ;;
    --copy-prod-to-dev) copy_prod=1; shift ;;
    --prod-backup-dir) prod_dir="${2:?--prod-backup-dir needs a value}"; shift 2 ;;
    --backup-dir) backup_dir="${2:?--backup-dir needs a value}"; shift 2 ;;
    --yes|-y) assume_yes=1; shift ;;
    --allow-prod) allow_prod=1; shift ;;
    -h|--help) usage; exit 0 ;;
    *) fail "unknown option: $1"; usage; exit 2 ;;
  esac
done

if [ "$copy_prod" -eq 1 ]; then
  [ -z "$file" ] || { fail "--copy-prod-to-dev and --file exclude each other"; exit 2; }
  [ -z "$stack" ] || [ "$stack" = dev ] || { fail "--copy-prod-to-dev restores into dev only"; exit 2; }
  stack=dev
  file="$(find "$prod_dir" -maxdepth 1 -type f -name 'pss-prod-[0-9]*.dump' 2>/dev/null | sort | tail -n 1)"
  [ -n "$file" ] || { fail "no production dump (pss-prod-<time>.dump) in $prod_dir"; exit 1; }
fi
[[ "$stack" =~ ^(dev|prod)$ ]] || { fail "--stack must be dev or prod"; usage; exit 2; }
[ -n "$file" ] || { fail "--file is required (or --copy-prod-to-dev)"; usage; exit 2; }
if [ "$stack" = prod ] && [ "$allow_prod" -ne 1 ]; then
  fail "restoring INTO production needs --allow-prod"
  exit 2
fi
[ -f "$file" ] && [ -r "$file" ] || { fail "cannot read the dump: $file"; exit 1; }
[ -n "$backup_dir" ] || backup_dir="${PSS_BACKUP_DIR:-/srv/pss/backups/$stack}"

command -v flock >/dev/null 2>&1 || { fail "flock (util-linux) is required"; exit 1; }
docker info >/dev/null 2>&1 || { fail "cannot talk to Docker"; exit 1; }

container_of() {
  docker ps --all --quiet \
    --filter "label=com.docker.compose.project=pss-${stack}" \
    --filter "label=com.docker.compose.service=$1" | head -n 1
}
postgres="$(docker ps --quiet \
  --filter "label=com.docker.compose.project=pss-${stack}" \
  --filter "label=com.docker.compose.service=postgres" | head -n 1)"
[ -n "$postgres" ] || { fail "no running PostgreSQL container for stack ${stack} (project pss-${stack})"; exit 1; }
api="$(container_of api)"

# Nothing is changed before the dump is known to be a valid archive.
docker exec -i "$postgres" pg_restore --list < "$file" >/dev/null \
  || { fail "not a valid dump (pg_restore --list failed): $file"; exit 1; }

database="$(docker exec "$postgres" printenv POSTGRES_DB)"
if [ "$assume_yes" -ne 1 ]; then
  echo "This REPLACES all data in the database '${database}' of the ${stack} stack with:" >&2
  echo "  ${file}" >&2
  echo "A safety dump of the current data is taken first." >&2
  if [ ! -t 0 ]; then
    echo "Not a terminal: pass --yes to confirm." >&2
    exit 1
  fi
  read -r -p "Type 'yes' to continue: " answer
  [ "$answer" = "yes" ] || { echo "Aborted; nothing was changed." >&2; exit 1; }
fi

umask 077
mkdir -p "$backup_dir"
exec 8>"$backup_dir/.restore.lock"
flock --nonblock 8 || { fail "another restore of this stack is running"; exit 75; }

here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
log "1/4 safety dump of the current ${stack} database"
safety_before="$(find "$backup_dir" -maxdepth 1 -name "pss-${stack}-prerestore-*.dump" 2>/dev/null | sort | tail -n 1)"
"$here/backup-db.sh" --stack "$stack" --backup-dir "$backup_dir" --label prerestore \
  || { fail "the safety dump failed; nothing was changed"; exit 1; }
safety="$(find "$backup_dir" -maxdepth 1 -name "pss-${stack}-prerestore-*.dump" | sort | tail -n 1)"
[ "$safety" != "$safety_before" ] || { fail "no new safety dump found; nothing was changed"; exit 1; }

recover_hint() {
  fail "the restore failed. The API stays stopped. The data from before is in:"
  fail "  ${safety}"
  fail "load it back with: $0 --stack ${stack} --file ${safety} --yes"
}

if [ -n "$api" ] && [ "$(docker inspect --format '{{.State.Running}}' "$api")" = true ]; then
  log "2/4 stopping the API"
  docker stop "$api" >/dev/null
else
  log "2/4 the API is not running"
fi

log "3/4 recreating the database and loading $(basename "$file")"
docker exec "$postgres" sh -c '
  set -e
  psql --username="$POSTGRES_USER" --dbname=postgres -v ON_ERROR_STOP=1 \
    -c "DROP DATABASE IF EXISTS \"$POSTGRES_DB\" WITH (FORCE)" \
    -c "CREATE DATABASE \"$POSTGRES_DB\""
' >/dev/null || { recover_hint; exit 1; }
docker exec -i "$postgres" sh -c \
  'exec pg_restore --username="$POSTGRES_USER" --dbname="$POSTGRES_DB" --no-owner --exit-on-error' \
  < "$file" || { recover_hint; exit 1; }

if [ -n "$api" ]; then
  log "4/4 starting the API"
  docker start "$api" >/dev/null
  status=starting
  for _ in $(seq 1 45); do
    status="$(docker inspect --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}none{{end}}' "$api")"
    [ "$status" = healthy ] && break
    sleep 2
  done
  [ "$status" = healthy ] || { fail "the API is ${status} after the restore (database restored; see 'docker logs')"; exit 1; }
  docker exec "$api" node -e \
    "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/api/health').then(async r=>{console.log('[restore] health',r.status,await r.text());process.exit(r.ok?0:1)})" \
    || { fail "/api/health does not answer 200"; exit 1; }
else
  log "4/4 no API container in this stack; skipping the health check"
fi
log "done. Safety dump of the previous data: ${safety}"
