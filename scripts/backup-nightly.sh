#!/usr/bin/env bash
# The nightly backup of one stack: a local dump, then the encrypted copy off the server,
# with a ping to healthchecks.io on the way so a night without a backup is noticed.
#
#   scripts/backup-nightly.sh --stack prod
#
# Order: ping /start -> backup-db.sh -> backup-offsite.sh --latest -> ping /0.
# When a step fails the next one does not run, the script pings /<exit code of the step>
# (healthchecks.io treats any code except 0 as a failure and sends the alert) and exits with
# that code. The ping is optional: without PSS_HC_PING_URL in the configuration file
# (see backup-offsite.sh) nothing is pinged, and a ping that does not go through is only a
# line in the log: it never stops or fails the backup. The URL contains a secret, so it is
# never printed and not put in the argument list of curl.
#
# Exit codes: those of the failed step. backup-db.sh: 1 failure, 2 usage, 75 a backup or a
# restore is running. backup-offsite.sh: 1 configuration or no dump, 3 encryption, 4 upload.
# 3 and 4 mean "the local dump exists, the copy off the server does not".
#
# Options (the same as in the two scripts):
#   --stack dev|prod   (required)
#   --backup-dir DIR   default: $PSS_BACKUP_DIR, else /srv/pss/backups/<stack>
#   --config PATH      default: $PSS_OFFSITE_DIR or /srv/pss/offsite, then <stack>.env
set -euo pipefail

stack=""
backup_dir=""
config=""

log() { echo "[nightly] $*"; }
fail() { echo "[nightly] ERROR: $*" >&2; }
usage() { sed -n '2,/^set -euo/p' "$0" | sed '$d' | sed 's/^# \{0,1\}//' >&2; }

while [ "$#" -gt 0 ]; do
  case "$1" in
    --stack) stack="${2:?--stack needs a value}"; shift 2 ;;
    --backup-dir) backup_dir="${2:?--backup-dir needs a value}"; shift 2 ;;
    --config) config="${2:?--config needs a value}"; shift 2 ;;
    -h|--help) usage; exit 0 ;;
    *) fail "unknown option: $1"; usage; exit 2 ;;
  esac
done
[[ "$stack" =~ ^(dev|prod)$ ]] || { fail "--stack must be dev or prod"; usage; exit 2; }
[ -n "$config" ] || config="${PSS_OFFSITE_DIR:-/srv/pss/offsite}/${stack}.env"

here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
shared=(--stack "$stack")
[ -z "$backup_dir" ] || shared+=(--backup-dir "$backup_dir")

# The ping address: the same KEY=VALUE reading as in backup-offsite.sh. A missing or
# unreadable file only means "no ping"; backup-offsite.sh reports the file itself.
hc_url=""
if [ -f "$config" ] && [ -r "$config" ]; then
  line="$(grep -E '^[[:space:]]*PSS_HC_PING_URL=' "$config" | tail -n 1)" || true
  hc_url="${line#*=}"
  hc_url="${hc_url%$'\r'}"
  hc_url="${hc_url#"${hc_url%%[![:space:]]*}"}"
  hc_url="${hc_url%"${hc_url##*[![:space:]]}"}"
  case "$hc_url" in
    \"*\") hc_url="${hc_url#\"}"; hc_url="${hc_url%\"}" ;;
    "'"*"'") hc_url="${hc_url#\'}"; hc_url="${hc_url%\'}" ;;
  esac
  hc_url="${hc_url%/}"
  if [ -n "$hc_url" ] && ! [[ "$hc_url" =~ ^https://[A-Za-z0-9._~:/-]+$ ]]; then
    log "WARNING: PSS_HC_PING_URL is not a plain https URL; the ping is off"
    hc_url=""
  fi
fi

# One ping. The address goes to curl on its standard input (a curl config), so it is not in
# the process list. Whatever happens, the backup goes on.
ping() {
  [ -n "$hc_url" ] || return 0
  local rc=0
  printf 'url = "%s/%s"\n' "$hc_url" "$1" \
    | curl --config - --silent --fail --max-time 10 --retry 2 --proto '=https' --output /dev/null || rc=$?
  [ "$rc" -eq 0 ] || log "WARNING: the healthchecks ping ($1) did not go through (curl exit code ${rc})"
  return 0
}

# Runs one step; on failure pings /<code> and leaves with the code of the step.
step() {
  local what="$1" rc=0
  shift
  log "${what}"
  "$@" || rc=$?
  if [ "$rc" -ne 0 ]; then
    fail "${what} failed (exit code ${rc})"
    ping "$rc"
    exit "$rc"
  fi
}

ping start
step "local backup (backup-db.sh)" "$here/backup-db.sh" "${shared[@]}"
step "copy off the server (backup-offsite.sh)" "$here/backup-offsite.sh" "${shared[@]}" --config "$config" --latest
ping 0
log "done"
