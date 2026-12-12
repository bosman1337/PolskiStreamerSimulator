#!/usr/bin/env bash
# Encrypts one database dump made by backup-db.sh and copies it OFF the server (a
# private Backblaze B2 bucket, through rclone). The server can only add files: it has no
# key to read, list or delete anything in the bucket.
#
#   scripts/backup-offsite.sh --stack prod --latest
#   scripts/backup-offsite.sh --stack prod --file /srv/pss/backups/prod/pss-prod-predeploy-<time>.dump
#
# How it works:
#   1. the dump is encrypted with `age` for the PUBLIC keys in age-recipients.txt (the
#      private key is never on the server) into a temporary file (mode 600) next to the dump;
#   2. `rclone copyto` writes it to <target>/daily/<dump name>.age;
#   3. the first successful upload of a month is also written to <target>/monthly/ and
#      only then the marker .offsite-monthly-YYYY-MM is made in the backup directory.
# The temporary file is removed on every exit. The local dump is never changed or deleted,
# and nothing is ever deleted in the bucket (no sync, move, delete, purge or cleanup:
# expiry is the lifecycle rule of the bucket).
#
# Configuration: /srv/pss/offsite/<stack>.env (mode 600, owner pss-deploy), lines
#   PSS_OFFSITE_TARGET=<rclone remote>:<bucket>/<stack>     (required; must end in /<stack>)
#   PSS_HC_PING_URL=https://hc-ping.com/<uuid>               (optional; used by backup-nightly.sh)
# The files next to it are rclone.conf (mode 600) and age-recipients.txt. The values are
# never printed. The file is read as KEY=VALUE lines, it is not run as a script.
#
# Options:
#   --stack dev|prod   the stack the dump belongs to (required)
#   --file FILE        the dump to send; its name must be pss-<stack>-*.dump
#   --latest           the newest pss-<stack>-<digits>*.dump of the backup directory (the same
#                      pattern as restore-db.sh --copy-prod-to-dev: skips prerestore and
#                      other labelled dumps); exactly one of --file and --latest
#   --backup-dir DIR   backup directory (default: $PSS_BACKUP_DIR, else /srv/pss/backups/<stack>)
#   --config PATH      configuration file (default: $PSS_OFFSITE_DIR or /srv/pss/offsite,
#                      then <stack>.env)
#
# Exit codes: 0 sent; 1 configuration problem or no dump; 2 wrong usage; 3 encryption
#             failed; 4 upload failed; 75 another upload of this stack is running.
#             On 3 and 4 the local dump exists and is untouched; only the copy is missing.
set -euo pipefail

stack=""
file=""
latest=0
backup_dir="${PSS_BACKUP_DIR:-}"
config=""

log() { echo "[offsite] $*"; }
fail() { echo "[offsite] ERROR: $*" >&2; }
usage() { sed -n '2,/^set -euo/p' "$0" | sed '$d' | sed 's/^# \{0,1\}//' >&2; }

while [ "$#" -gt 0 ]; do
  case "$1" in
    --stack) stack="${2:?--stack needs a value}"; shift 2 ;;
    --file) file="${2:?--file needs a value}"; shift 2 ;;
    --latest) latest=1; shift ;;
    --backup-dir) backup_dir="${2:?--backup-dir needs a value}"; shift 2 ;;
    --config) config="${2:?--config needs a value}"; shift 2 ;;
    -h|--help) usage; exit 0 ;;
    *) fail "unknown option: $1"; usage; exit 2 ;;
  esac
done

[[ "$stack" =~ ^(dev|prod)$ ]] || { fail "--stack must be dev or prod"; usage; exit 2; }
if [ -n "$file" ] && [ "$latest" -eq 1 ]; then fail "--file and --latest exclude each other"; exit 2; fi
if [ -z "$file" ] && [ "$latest" -eq 0 ]; then fail "give --file FILE or --latest"; usage; exit 2; fi
[ -n "$config" ] || config="${PSS_OFFSITE_DIR:-/srv/pss/offsite}/${stack}.env"
[ -n "$backup_dir" ] || backup_dir="/srv/pss/backups/$stack"

# --- configuration (nothing from it is ever printed) --------------------------------------
# The value of NAME in a KEY=VALUE file: the last line wins, quotes are removed, nothing
# is evaluated.
env_value() {
  local line value
  line="$(grep -E "^[[:space:]]*$2=" "$1" | tail -n 1)" || true
  value="${line#*=}"
  value="${value%$'\r'}"
  value="${value#"${value%%[![:space:]]*}"}"
  value="${value%"${value##*[![:space:]]}"}"
  case "$value" in
    \"*\") value="${value#\"}"; value="${value%\"}" ;;
    "'"*"'") value="${value#\'}"; value="${value%\'}" ;;
  esac
  printf '%s' "$value"
}
# Refuses a secret file that group or others can open.
private_file() {
  local mode
  if ! [ -f "$1" ] || ! [ -r "$1" ]; then fail "cannot read $2 ($1)"; exit 1; fi
  mode="$(stat -c %a "$1")"
  if (( (8#$mode & 8#077) != 0 )); then
    fail "$2 must not be accessible to group or others (chmod 600 $1)"
    exit 1
  fi
}

private_file "$config" "the configuration file"
config_dir="$(cd "$(dirname "$config")" && pwd)"
rclone_conf="$config_dir/rclone.conf"
recipients="$config_dir/age-recipients.txt"
private_file "$rclone_conf" "rclone.conf"
[ -s "$recipients" ] || { fail "age-recipients.txt is missing or empty ($recipients)"; exit 1; }
# The private key must never be on the server: the whole point of the encryption.
if grep -q 'AGE-SECRET-KEY' "$recipients"; then
  fail "age-recipients.txt contains a PRIVATE key. Remove it from the server and use only public keys (age1...)"
  exit 1
fi
grep -q '^age1' "$recipients" || { fail "age-recipients.txt has no public key (a line starting with age1)"; exit 1; }

target="$(env_value "$config" PSS_OFFSITE_TARGET)"
[ -n "$target" ] || { fail "PSS_OFFSITE_TARGET is not set in the configuration file"; exit 1; }
# <remote>:<bucket>[/path]/<stack>: a rclone remote (a plain path would copy to this disk)
# and the last part must be the stack, so dev can never write into the prod folder.
if ! [[ "$target" =~ ^[A-Za-z0-9_][A-Za-z0-9_.+-]*:[A-Za-z0-9][A-Za-z0-9._/-]*$ ]] || [[ "$target" == *'//'* ]] \
   || [[ "$target" == *'/..'* ]] || [[ "${target##*/}" != "$stack" ]]; then
  fail "PSS_OFFSITE_TARGET must look like <remote>:<bucket>/${stack} (the last part is the stack)"
  exit 1
fi

# --- the dump ----------------------------------------------------------------------------
if [ "$latest" -eq 1 ]; then
  # find fails on a missing directory; with pipefail that would end the script silently.
  file="$(find "$backup_dir" -maxdepth 1 -type f -name "pss-${stack}-[0-9]*.dump" 2>/dev/null | sort | tail -n 1)" || file=""
  [ -n "$file" ] || { fail "no dump pss-${stack}-<time>.dump in ${backup_dir}"; exit 1; }
fi
if ! [ -f "$file" ] || ! [ -r "$file" ]; then fail "cannot read the dump: $file"; exit 1; fi
[ -s "$file" ] || { fail "the dump is empty: $file"; exit 1; }
name="$(basename "$file")"
[[ "$name" =~ ^pss-${stack}-[A-Za-z0-9._-]+\.dump$ ]] || { fail "the dump name must be pss-${stack}-<...>.dump, not: $name"; exit 2; }
dump_dir="$(cd "$(dirname "$file")" && pwd)"

command -v age >/dev/null 2>&1 || { fail "age is not installed"; exit 1; }
command -v rclone >/dev/null 2>&1 || { fail "rclone is not installed"; exit 1; }
command -v flock >/dev/null 2>&1 || { fail "flock (util-linux) is required"; exit 1; }

umask 077
exec 9>"$dump_dir/.offsite.lock"
flock --nonblock 9 || { fail "another upload of this stack is running"; exit 75; }

encrypted="$dump_dir/.offsite-${name}.age.tmp"
# Leftovers of a run that was killed (SIGKILL skips the trap); we hold the lock.
find "$dump_dir" -maxdepth 1 -type f -name '.offsite-*.age.tmp' -delete
trap 'rm -f "$encrypted"' EXIT
trap 'exit 143' TERM
trap 'exit 130' INT

log "encrypting ${name}"
age --recipients-file "$recipients" --output "$encrypted" "$file" \
  || { fail "age failed to encrypt the dump (the local dump is untouched)"; exit 3; }
[ -s "$encrypted" ] || { fail "the encrypted file is empty (the local dump is untouched)"; exit 3; }
chmod 600 "$encrypted"

# Only writing: --no-check-dest skips the look at the destination (a listing the key may
# not do). No -v: the verbose output would show names from the configuration.
rclone_copy() {
  RCLONE_CONFIG="$rclone_conf" rclone copyto "$encrypted" "$1" \
    --no-check-dest \
    --retries 3 --low-level-retries 5 --contimeout 30s --timeout 10m
}

log "uploading ${name}.age to daily/"
rclone_copy "${target}/daily/${name}.age" \
  || { fail "the upload to daily/ failed (the local dump is untouched, run it again)"; exit 4; }

month="$(date -u +%Y-%m)"
marker="$dump_dir/.offsite-monthly-${month}"
if [ ! -e "$marker" ]; then
  log "first upload of ${month}: also writing to monthly/"
  rclone_copy "${target}/monthly/${name}.age" \
    || { fail "the upload to monthly/ failed (daily/ is done; the next run tries monthly/ again)"; exit 4; }
  : > "$marker"
fi
log "done: ${name}"
