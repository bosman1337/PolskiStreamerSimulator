#!/usr/bin/env bash
# One command to bring up the local stack (PostgreSQL + migrations + API).
#   ./scripts/setup-local.sh          create .env if missing, build, start, check health
#   ./scripts/setup-local.sh --reset  also delete the local database volume first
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

if [ "${1:-}" = "--reset" ]; then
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
