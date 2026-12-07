#!/bin/sh
# Runs once, when the PostgreSQL data directory is created. Adds the separate
# database used by the API tests (its name must end with _test).
set -eu
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" \
  -c "CREATE DATABASE ${POSTGRES_DB}_test OWNER ${POSTGRES_USER}"
