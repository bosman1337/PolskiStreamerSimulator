#!/usr/bin/env bash
# Disk space alarm for the server: pings healthchecks.io on every run, with /fail when the
# root disk is at or above the threshold (healthchecks.io then sends the alert). A run
# that does not happen at all is also noticed (the check expects a ping every hour).
#
#   scripts/disk-check.sh [--threshold 80] [--config /srv/pss/offsite/disk.env]
#
# The ping address is PSS_HC_PING_URL in the config file (KEY=VALUE, mode 600). It holds a
# secret, so it is never printed. Without it the script only prints and sets the exit code.
#
# Exit codes: 0 below the threshold, 1 at or above it, 2 usage.
set -euo pipefail

threshold=80
config="${PSS_OFFSITE_DIR:-/srv/pss/offsite}/disk.env"

log() { echo "[disk] $*"; }
fail() { echo "[disk] ERROR: $*" >&2; }
usage() { sed -n '2,/^set -euo/p' "$0" | sed '$d' | sed 's/^# \{0,1\}//' >&2; }

while [ "$#" -gt 0 ]; do
  case "$1" in
    --threshold) threshold="${2:?--threshold needs a value}"; shift 2 ;;
    --config) config="${2:?--config needs a value}"; shift 2 ;;
    -h|--help) usage; exit 0 ;;
    *) fail "unknown option: $1"; usage; exit 2 ;;
  esac
done
[[ "$threshold" =~ ^[0-9]+$ ]] || { fail "--threshold must be a number"; exit 2; }

used="$(df --output=pcent / | tail -n 1 | tr -dc '0-9')"
status=0
[ "$used" -lt "$threshold" ] || status=1

hc_url=""
if [ -r "$config" ]; then
  hc_url="$(sed -n 's/^[[:space:]]*PSS_HC_PING_URL=//p' "$config" | tail -n 1 | tr -d '\r"'"'"' ')"
fi
if [ -n "$hc_url" ]; then
  suffix=""
  [ "$status" -eq 0 ] || suffix="/fail"
  # The URL goes through stdin (curl --config), not the argument list.
  printf 'url = "%s%s"\n' "$hc_url" "$suffix" \
    | curl -fsS -m 10 --retry 3 -o /dev/null --config - 2> /dev/null \
    || log "the ping did not go through"
fi

if [ "$status" -eq 0 ]; then
  log "root disk ${used}% used, below ${threshold}%"
else
  log "root disk ${used}% used: at or above ${threshold}%"
fi
exit "$status"
