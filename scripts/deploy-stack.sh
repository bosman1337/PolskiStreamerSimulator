#!/usr/bin/env bash
# Deploys one Compose stack (dev or prod) in a fixed order, with the database
# migration as a gate before the new API starts:
#
#   1. pull the images            (skipped with --no-pull)
#   2. start PostgreSQL           and wait until it is healthy
#   3. run the migration          one-shot `migrate` service: prisma migrate deploy
#   4. start / update the stack   only when step 3 succeeded; waits for the health checks
#
# When the migration fails the script stops with exit code 3 BEFORE step 4: the
# running API, game and admin containers are not touched, so the previous version
# keeps answering. Only one deploy per stack runs at a time (flock on a lock file in
# the stack directory); prisma migrate deploy also takes its own advisory lock in
# the database, so two migrations can never run in parallel.
#
#   scripts/deploy-stack.sh --dir /srv/pss/dev --tag <commit-sha>
#
# Options:
#   --dir DIR           stack directory with compose.yml and .env (default: current)
#   --compose-file F    compose file name or path, relative to DIR (default: compose.yml)
#   --env-file F        env file name or path, relative to DIR (default: .env)
#   --tag TAG           image tag to deploy; sets PSS_TAG for this run only. Without it
#                       the tag of the environment or of the env file is used.
#   --no-pull           do not pull (images already on the host, e.g. built locally)
#
# Exit codes: 0 deployed; 1 other failure (missing file, pull, PostgreSQL);
#             2 wrong usage; 3 migration failed (nothing was restarted);
#             4 the stack did not become healthy after the migration (the previous
#             image is printed, redeploy it with --tag to roll back);
#             75 another deploy of this stack is running.
#
# The script prints no variables and never runs `set -x` or `docker compose config`,
# so the database password in the env file does not reach the log.
set -euo pipefail

dir="."
compose_file="compose.yml"
env_file=".env"
tag=""
pull=1

log() { echo "[deploy] $*"; }
fail() { echo "[deploy] ERROR: $*" >&2; }

usage() {
  sed -n '2,/^set -euo/p' "$0" | sed '$d' | sed 's/^# \{0,1\}//' >&2
}

while [ "$#" -gt 0 ]; do
  case "$1" in
    --dir) dir="${2:?--dir needs a value}"; shift 2 ;;
    --compose-file) compose_file="${2:?--compose-file needs a value}"; shift 2 ;;
    --env-file) env_file="${2:?--env-file needs a value}"; shift 2 ;;
    --tag) tag="${2:?--tag needs a value}"; shift 2 ;;
    --no-pull) pull=0; shift ;;
    -h|--help) usage; exit 0 ;;
    *) fail "unknown option: $1"; usage; exit 2 ;;
  esac
done

if [ -n "$tag" ] && ! [[ "$tag" =~ ^[A-Za-z0-9_][A-Za-z0-9_.-]{0,127}$ ]]; then
  fail "--tag is not a valid image tag"
  exit 2
fi

cd "$dir"
[ -f "$compose_file" ] || { fail "compose file not found: $dir/$compose_file"; exit 1; }
[ -f "$env_file" ] || { fail "env file not found: $dir/$env_file"; exit 1; }
docker compose version >/dev/null 2>&1 || { fail "Docker Compose plugin is required"; exit 1; }
command -v flock >/dev/null 2>&1 || { fail "flock (util-linux) is required"; exit 1; }

# One deploy per stack at a time. The lock is released when the script exits.
exec 9>.deploy.lock
if ! flock --nonblock 9; then
  fail "another deploy of this stack is running (lock: $dir/.deploy.lock)"
  exit 75
fi

if [ -n "$tag" ]; then
  # A variable of the environment wins over the env file in Compose.
  export PSS_TAG="$tag"
fi

compose() { docker compose --env-file "$env_file" -f "$compose_file" "$@"; }

# Image of the API container that runs now ("none" on the first deploy).
running_api_image() {
  local id
  id="$(compose ps --quiet api 2>/dev/null | head -n 1 || true)"
  if [ -n "$id" ]; then
    docker inspect --format '{{.Config.Image}}' "$id" 2>/dev/null || echo none
  else
    echo none
  fi
}

previous_image="$(running_api_image)"
log "API image running now: ${previous_image}"

if [ "$pull" -eq 1 ]; then
  log "1/4 pulling images"
  compose pull || { fail "pull failed"; exit 1; }
else
  log "1/4 pull skipped (--no-pull)"
fi

log "2/4 starting PostgreSQL"
compose up --detach --wait postgres || { fail "PostgreSQL did not become healthy"; exit 1; }

log "3/4 running the migration"
if ! compose run --rm --no-TTY migrate; then
  fail "the migration failed; nothing was restarted"
  fail "API image still running: $(running_api_image)"
  fail "see 'Migration failed' in docker/README.md to fix it and deploy again"
  exit 3
fi

log "4/4 starting the stack"
if ! compose up --detach --wait --wait-timeout 180; then
  fail "the stack did not become healthy after the migration"
  fail "API image before this deploy: ${previous_image}"
  if [ "$previous_image" != none ]; then
    fail "roll back with: $0 --dir $dir --tag ${previous_image##*:}"
  fi
  exit 4
fi

log "deployed; API image: $(running_api_image)"
compose ps
