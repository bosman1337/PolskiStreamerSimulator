#!/usr/bin/env bash
# Smoke test of the API images: PostgreSQL + the migrate image + the runtime image.
#   ./scripts/smoke-api.sh <api-image> <migrate-image>
# It starts a throwaway network with a database, applies the migrations with the
# migrate image, starts the runtime image and expects GET /api/health to return
# HTTP 200 with "status":"ok" and "database":"up". Everything is removed on exit. Used by CI
# (job "docker (api)") and runnable locally after `docker build`.
set -euo pipefail

API_IMAGE="${1:?usage: smoke-api.sh <api-image> <migrate-image>}"
MIGRATE_IMAGE="${2:?usage: smoke-api.sh <api-image> <migrate-image>}"

suffix="$$"
net="pss-smoke-${suffix}"
pg="pss-smoke-pg-${suffix}"
api="pss-smoke-api-${suffix}"
db_url="postgresql://pss:pss@${pg}:5432/pss"

cleanup() {
  status=$?
  if [ "$status" -ne 0 ]; then
    echo "--- smoke test failed (exit ${status}); container logs ---" >&2
    docker logs "$pg" 2>&1 | tail -n 20 >&2 || true
    docker logs "$api" 2>&1 | tail -n 40 >&2 || true
  fi
  docker rm -f "$api" "$pg" >/dev/null 2>&1 || true
  docker network rm "$net" >/dev/null 2>&1 || true
  exit "$status"
}
trap cleanup EXIT

docker network create "$net" >/dev/null
docker run -d --name "$pg" --network "$net" \
  -e POSTGRES_USER=pss -e POSTGRES_PASSWORD=pss -e POSTGRES_DB=pss \
  postgres:17-alpine >/dev/null

echo "Waiting for PostgreSQL"
for _ in $(seq 1 30); do
  if docker exec "$pg" pg_isready -U pss -d pss >/dev/null 2>&1; then break; fi
  sleep 2
done
docker exec "$pg" pg_isready -U pss -d pss >/dev/null

echo "Applying migrations (${MIGRATE_IMAGE})"
docker run --rm --network "$net" -e DATABASE_URL="$db_url" "$MIGRATE_IMAGE"

echo "Starting the API (${API_IMAGE})"
docker run -d --name "$api" --network "$net" -p 127.0.0.1::3000 \
  -e DATABASE_URL="$db_url" -e PORT=3000 "$API_IMAGE" >/dev/null
host_port="$(docker port "$api" 3000/tcp | head -n 1 | sed 's/.*://')"

echo "Checking /api/health on port ${host_port}"
body=""
for _ in $(seq 1 30); do
  if body="$(curl --fail --silent --show-error "http://127.0.0.1:${host_port}/api/health" 2>/dev/null)"; then
    break
  fi
  sleep 2
done
echo "$body"
case "$body" in
  *'"status":"ok"'*'"database":"up"'* | *'"database":"up"'*'"status":"ok"'*)
    echo "Smoke test passed." ;;
  *) echo "Health check did not report status ok and database up" >&2; exit 1 ;;
esac
