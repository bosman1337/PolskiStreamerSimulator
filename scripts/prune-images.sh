#!/usr/bin/env bash
# Removes old application images from the server so the disk does not fill up (every
# deploy pulls three images of about 90 MB to 300 MB and nothing removed the old ones).
#
#   scripts/prune-images.sh [--keep-newest N] [--min-free-gb G] [--dry-run]
#
# Only images of ghcr.io/bosman1337/pss-* are touched. These are always kept:
#   - the image of every container that exists (running or stopped),
#   - the tag in PSS_TAG of /srv/pss/dev/.env and /srv/pss/prod/.env. At the start of a
#     deploy this is the version that runs now, so the rollback target is never removed,
#   - the N newest tags of each image (default 3).
# Volumes, networks, build cache, the database, the backups and the dangling images (<none>)
# are never touched: a dangling image has no name, so it cannot be told from another app.
#
# --min-free-gb G: do nothing when the root disk has at least G GB free (used before a
# deploy so a healthy disk is left alone). --dry-run: only list what would be removed.
#
# Exit codes: 0 done, 2 usage. A single image that cannot be removed is only a line in
# the log (it is in use or already gone).
set -euo pipefail

keep_newest=3
min_free_gb=0
dry_run=0
prefix="ghcr.io/bosman1337/pss-"
stacks_dir="${PSS_STACKS_DIR:-/srv/pss}"

log() { echo "[prune] $*"; }
fail() { echo "[prune] ERROR: $*" >&2; }
usage() { sed -n '2,/^set -euo/p' "$0" | sed '$d' | sed 's/^# \{0,1\}//' >&2; }

while [ "$#" -gt 0 ]; do
  case "$1" in
    --keep-newest) keep_newest="${2:?--keep-newest needs a value}"; shift 2 ;;
    --min-free-gb) min_free_gb="${2:?--min-free-gb needs a value}"; shift 2 ;;
    --dry-run) dry_run=1; shift ;;
    -h|--help) usage; exit 0 ;;
    *) fail "unknown option: $1"; usage; exit 2 ;;
  esac
done
[[ "$keep_newest" =~ ^[0-9]+$ ]] || { fail "--keep-newest must be a number"; exit 2; }
[[ "$min_free_gb" =~ ^[0-9]+$ ]] || { fail "--min-free-gb must be a number"; exit 2; }

free_gb="$(( $(df -k --output=avail / | tail -n 1 | tr -dc 0-9) / 1048576 ))"
if [ "$min_free_gb" -gt 0 ] && [ "$free_gb" -ge "$min_free_gb" ]; then
  log "${free_gb} GB free, at least ${min_free_gb} GB: nothing to do"
  exit 0
fi

keep="$(mktemp)"
trap 'rm -f "$keep"' EXIT

# Images of existing containers, running or stopped (by full image id, so a moved tag is still covered).
docker ps -aq | xargs -r docker inspect --format '{{.Image}}' >> "$keep" || true
# The version each stack runs now (and so would roll back to).
for stack in dev prod; do
  env_file="${stacks_dir}/${stack}/.env"
  [ -r "$env_file" ] || continue
  tag="$(sed -n 's/^PSS_TAG=//p' "$env_file" | tail -n 1 | tr -d '\r"'"'"' ')"
  [ -z "$tag" ] || echo "tag:${tag}" >> "$keep"
done
# The newest N tags of each image.
docker images --format '{{.Repository}} {{.Tag}} {{.CreatedAt}}' \
  | awk -v p="$prefix" 'index($1, p) == 1' | sort -k3,4r \
  | awk -v n="$keep_newest" '{c[$1]++; if (c[$1] <= n) print "tag:" $2}' >> "$keep"

removed=0
kept=0
while read -r repo tag id; do
  if grep -qxF "tag:${tag}" "$keep" || grep -qxF "$id" "$keep"; then
    kept=$((kept + 1))
    continue
  fi
  if [ "$dry_run" -eq 1 ]; then
    log "would remove ${repo}:${tag}"
    removed=$((removed + 1))
  elif docker image rm "${repo}:${tag}" > /dev/null 2>&1; then
    removed=$((removed + 1))
  else
    log "could not remove ${repo}:${tag} (in use?)"
  fi
done < <(docker images --no-trunc --format '{{.Repository}} {{.Tag}} {{.ID}}' | awk -v p="$prefix" 'index($1, p) == 1')

log "removed ${removed}, kept ${kept}; $(df -h --output=avail / | tail -n 1 | tr -d ' ') free"
