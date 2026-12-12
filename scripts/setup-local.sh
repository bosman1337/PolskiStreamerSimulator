#!/usr/bin/env bash
# One command to bring up the local stack (PostgreSQL + migrations + API).
#   ./scripts/setup-local.sh          create .env if missing, build, start, check health
#   ./scripts/setup-local.sh --reset  also delete the local database volume first
#                                     (asks for confirmation; add --yes to skip it)
# Needs Docker with the Compose plugin. Safe to run again.
set -euo pipefail

cd "$(dirname "$0")/.."
COMPOSE=(docker compose --env-file .env -f docker/compose.local.yml)

if ! docker compose version >/dev/null 2>&1; then
  echo "Docker Compose is required: https://docs.docker.com/compose/install/" >&2
  exit 1
fi

if [ ! -f .env ]; then
  cp .env.example .env
  echo "Created .env from .env.example (example values, local use only)."
fi

reset=0
assume_yes=0
for arg in "$@"; do
  case "$arg" in
    --reset) reset=1 ;;
    --yes|-y) assume_yes=1 ;;
    *) echo "Unknown option: $arg (use --reset and optionally --yes)" >&2; exit 2 ;;
  esac
done

if [ "$reset" -eq 1 ]; then
  if [ "$assume_yes" -ne 1 ]; then
    echo "--reset deletes the local database volume: ALL data in the 'pss' and" >&2
    echo "'pss_test' databases is lost." >&2
    if [ ! -t 0 ]; then
      echo "Not a terminal: pass --yes to confirm." >&2
      exit 1
    fi
    read -r -p "Type 'yes' to continue: " answer
    if [ "$answer" != "yes" ]; then
      echo "Aborted; nothing was deleted." >&2
      exit 1
    fi
  fi
  echo "Deleting the local database volume..."
  "${COMPOSE[@]}" down --volumes
fi

"${COMPOSE[@]}" up --build --detach --wait

# shellcheck disable=SC1091
set -a; . ./.env; set +a
url="http://127.0.0.1:${API_PORT:-3000}/api/health"
echo "Checking ${url}"
curl --fail --silent --show-error "$url"
echo
echo "Ready. Stop with: docker compose --env-file .env -f docker/compose.local.yml down"
