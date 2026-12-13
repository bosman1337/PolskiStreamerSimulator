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
#   --no-pull           do not pull (images already on the host, e.g. built locally);
#                       the migrate image is then not pulled either (run --pull never)
#
# Before anything is touched the script checks the stack (preflight, exit code 1 with
# a clear message): the compose and env files exist, Docker answers, PSS_IMAGE_PREFIX,
# PSS_TAG (or --tag) and POSTGRES_PASSWORD are set, no value is still a placeholder
# from the example file, POSTGRES_PASSWORD / POSTGRES_USER / POSTGRES_DB are URL-safe
# (they are embedded in DATABASE_URL) and the external network pss-proxy exists.
#
# Exit codes: 0 deployed; 1 other failure (preflight, pull, PostgreSQL);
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

# Absolute path of this script and of the stack, taken before the cd so that the
# rollback command in the messages works from any directory.
self="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/$(basename "${BASH_SOURCE[0]}")"
cd "$dir"
stack_dir="$PWD"

# ---- Preflight: nothing below runs when the stack is not ready ------------------
[ -f "$compose_file" ] || { fail "compose file not found: $stack_dir/$compose_file"; exit 1; }
[ -f "$env_file" ] || { fail "env file not found: $stack_dir/$env_file"; exit 1; }
command -v flock >/dev/null 2>&1 || { fail "flock (util-linux) is required"; exit 1; }
docker compose version >/dev/null 2>&1 || { fail "Docker Compose plugin is required"; exit 1; }
docker info >/dev/null 2>&1 || { fail "cannot talk to Docker (is the user in the docker group?)"; exit 1; }

# Value of a variable as Compose will see it: the environment wins over the env file,
# and the last line of the file wins. Quotes are removed, nothing is evaluated.
env_value() {
  local name="$1" value
  if [ -n "${!name:-}" ]; then printf '%s' "${!name}"; return; fi
  value="$(grep -E "^[[:space:]]*(export[[:space:]]+)?${name}=" "$env_file" | tail -n 1 || true)"
  value="${value#*=}"
  value="${value%"${value##*[![:space:]]}"}"
  case "$value" in
    \"*\") value="${value:1:${#value}-2}" ;;
    "'"*"'") value="${value:1:${#value}-2}" ;;
    *' #'*) value="${value%% #*}" ;;
  esac
  printf '%s' "$value"
}

# Only the NAME of a bad variable is printed, never its value.
preflight_fail() { fail "env file $stack_dir/$env_file: $1"; exit 1; }
for name in PSS_IMAGE_PREFIX PSS_TAG POSTGRES_PASSWORD; do
  if [ "$name" = PSS_TAG ] && [ -n "$tag" ]; then continue; fi
  [ -n "$(env_value "$name")" ] || preflight_fail "$name is not set"
  case "$(env_value "$name")" in
    replace-with-*) preflight_fail "$name still has the placeholder from the example file" ;;
  esac
done
for name in POSTGRES_PASSWORD POSTGRES_USER POSTGRES_DB; do
  value="$(env_value "$name")"
  [ -z "$value" ] || [[ "$value" =~ ^[A-Za-z0-9._~-]+$ ]] \
    || preflight_fail "$name must use only letters, digits and . _ ~ - (it is part of DATABASE_URL; for the password use: openssl rand -hex 24)"
done
if grep -q 'pss-proxy' "$compose_file"; then
  docker network inspect pss-proxy >/dev/null 2>&1 \
    || { fail "the Docker network pss-proxy does not exist; create it once: docker network create pss-proxy"; exit 1; }
fi

# One deploy per stack at a time. The lock is released when the script exits.
exec 9>.deploy.lock
if ! flock --nonblock 9; then
  fail "another deploy of this stack is running (lock: $stack_dir/.deploy.lock)"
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

# `pull` skips services in a profile unless the profile is named, so name `migrate`:
# otherwise its image would only be fetched later by `run`, also with --no-pull.
migrate_pull=()
if [ "$pull" -eq 1 ]; then
  # A disk with less than 5 GB free would fail the pull ("no space left on device"):
  # remove old images first (the server-installed script keeps what runs and what a
  # rollback needs). Its failure never stops the deploy.
  if [ -x /srv/pss/scripts/prune-images.sh ]; then
    /srv/pss/scripts/prune-images.sh --min-free-gb 5 < /dev/null || log "image cleanup failed, going on"
  fi
  log "1/4 pulling images"
  compose --profile migrate pull || { fail "pull failed"; exit 1; }
else
  log "1/4 pull skipped (--no-pull)"
  migrate_pull=(--pull never)
fi

log "2/4 starting PostgreSQL"
compose up --detach --wait postgres || { fail "PostgreSQL did not become healthy"; exit 1; }

log "3/4 running the migration"
if ! compose run --rm --no-TTY ${migrate_pull[@]+"${migrate_pull[@]}"} migrate; then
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
    rollback="$self --dir $stack_dir --tag ${previous_image##*:}"
    [ "$compose_file" = compose.yml ] || rollback="$rollback --compose-file $compose_file"
    [ "$env_file" = .env ] || rollback="$rollback --env-file $env_file"
    fail "roll back with: $rollback"
  fi
  exit 4
fi

log "deployed; API image: $(running_api_image)"
compose ps
