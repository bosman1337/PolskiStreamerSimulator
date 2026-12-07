#!/usr/bin/env bash
# Fails when a local Docker image is larger than a limit.
#   ./scripts/check-image-size.sh <image> <max-megabytes>
# Size = `docker image inspect --format '{{.Size}}'` (bytes in the local daemon, the
# same figure `docker images` prints), compared with <max-megabytes> * 1,000,000.
# Used by CI (job "docker (api)") to catch a runtime image that silently grows back
# (the Prisma CLI and Studio alone add ~170 MB).
set -euo pipefail

image="${1:?usage: check-image-size.sh <image> <max-megabytes>}"
max_mb="${2:?usage: check-image-size.sh <image> <max-megabytes>}"

bytes="$(docker image inspect --format '{{.Size}}' "$image")"
size_mb=$((bytes / 1000000))
echo "${image}: ${size_mb} MB (limit ${max_mb} MB)"
if [ "$bytes" -gt $((max_mb * 1000000)) ]; then
  echo "ERROR: ${image} is ${size_mb} MB, over the ${max_mb} MB limit." >&2
  echo "Check the Prisma clean-up step in docker/api.Dockerfile and any new runtime dependency." >&2
  exit 1
fi
