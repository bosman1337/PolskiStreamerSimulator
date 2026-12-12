#!/usr/bin/env bash
# server-setup.sh - prepares a fresh Ubuntu VPS to run the project with Docker Compose.
#
# What it does (every step is safe to run again; a step that is already done is skipped):
#   1. installs Docker and the Compose plugin from the Ubuntu repositories
#   2. creates the deployment user (key-only login, member of the docker group)
#   3. installs the public key for that user, after checking that it is a valid key
#   4. SSH hardening (password and keyboard-interactive login off) - ONLY in a second run,
#      with HARDEN_SSH=1 and VERIFIED_KEY_LOGIN=1, i.e. after you logged in as the
#      deployment user with the key in a NEW session. This is the two-step rule: the first
#      run never changes how you log in.
#   5. firewall (ufw): allows 22, 80 and 443 BEFORE it is switched on
#   6. automatic security updates (unattended-upgrades)
#   7. one folder per environment: /srv/pss/dev and /srv/pss/prod
#   8. off-site backup tools (age, rclone) and the configuration directory /srv/pss/offsite
#
# What it does NOT do: it never touches k3s, WireGuard or other services. A previous
# k3s/WireGuard installation was removed by hand on 2026-12-07 (one-off, not kept in the repo).
#
# Two-step usage:
#   Step 1 (install, keeps password login):
#     sudo DEPLOY_SSH_PUBKEY_FILE=/home/you/key.pub ./server-setup.sh
#   Step 2, only after a successful key login in a NEW session as the deployment user:
#     sudo HARDEN_SSH=1 VERIFIED_KEY_LOGIN=1 DEPLOY_SSH_PUBKEY_FILE=/home/you/key.pub ./server-setup.sh
#
# DEPLOY_SSH_PUBKEY is a PUBLIC key. Never put a private key or a password in this
# script, in an environment file or in the repository.
#
# Variables (all optional except the public key on the first run):
#   DEPLOY_USER              name of the deployment user             (default: pss-deploy)
#   DEPLOY_SSH_PUBKEY        public key to install for that user (one line)
#   DEPLOY_SSH_PUBKEY_FILE   file with that public key (one line)
#   HARDEN_SSH               1 = turn password login off (also needs VERIFIED_KEY_LOGIN=1)
#   VERIFIED_KEY_LOGIN       1 = you confirmed a key login as the deployment user
#   APP_ROOT                 parent of the environment folders       (default: /srv/pss)
#   ENVIRONMENTS             space separated environment names       (default: "dev prod")
set -euo pipefail

DEPLOY_USER="${DEPLOY_USER:-pss-deploy}"
APP_ROOT="${APP_ROOT:-/srv/pss}"
ENVIRONMENTS="${ENVIRONMENTS:-dev prod}"
HARDEN_SSH="${HARDEN_SSH:-0}"
VERIFIED_KEY_LOGIN="${VERIFIED_KEY_LOGIN:-0}"
export DEBIAN_FRONTEND=noninteractive

log() { printf '\n==> %s\n' "$*"; }
die() { printf 'ERROR: %s\n' "$*" >&2; exit 1; }
sshd_value() { sshd -T | awk -v k="$1" 'tolower($1)==k{print tolower($2)}'; }

[ "$(id -u)" -eq 0 ] || die "run as root (sudo ./server-setup.sh)"
. /etc/os-release
[ "${ID:-}" = "ubuntu" ] || die "this script supports Ubuntu only (found: ${ID:-unknown})"
log "System: ${PRETTY_NAME}"

# --- 1. Docker + Compose plugin -------------------------------------------------
log "Docker and the Compose plugin"
apt-get update -qq
apt-get install -y -qq docker.io docker-compose-v2 curl ca-certificates openssh-client >/dev/null
systemctl enable --now docker >/dev/null

# --- 2. Deployment user -----------------------------------------------------------
log "Deployment user '${DEPLOY_USER}'"
if ! id "${DEPLOY_USER}" >/dev/null 2>&1; then
  adduser --disabled-password --gecos "" "${DEPLOY_USER}" >/dev/null
fi
usermod -aG docker "${DEPLOY_USER}"   # note: docker group access is root-equivalent
passwd -l "${DEPLOY_USER}" >/dev/null 2>&1 || true   # no password login, ever

# --- 3. Public key: validated before it is installed ------------------------------------
log "Public key for '${DEPLOY_USER}'"
PUBKEY="${DEPLOY_SSH_PUBKEY:-}"
if [ -z "${PUBKEY}" ] && [ -n "${DEPLOY_SSH_PUBKEY_FILE:-}" ]; then
  PUBKEY="$(cat "${DEPLOY_SSH_PUBKEY_FILE}")"
fi
HOME_DIR="$(getent passwd "${DEPLOY_USER}" | cut -d: -f6)"
AUTH="${HOME_DIR}/.ssh/authorized_keys"
install -d -m 700 -o "${DEPLOY_USER}" -g "${DEPLOY_USER}" "${HOME_DIR}/.ssh"
touch "${AUTH}"
if [ -n "${PUBKEY}" ]; then
  [ "$(printf '%s\n' "${PUBKEY}" | wc -l)" -eq 1 ] || die "the public key must be exactly one line"
  TMPKEY="$(mktemp)"
  trap 'rm -f "${TMPKEY}"' EXIT
  printf '%s\n' "${PUBKEY}" > "${TMPKEY}"
  # ssh-keygen parses the key itself: a placeholder or a broken line is rejected here.
  ssh-keygen -l -f "${TMPKEY}" >/dev/null 2>&1 || die "DEPLOY_SSH_PUBKEY is not a valid public key"
  case "${PUBKEY}" in
    *PRIVATE*|*"BEGIN OPENSSH"*) die "this looks like a PRIVATE key; only the .pub file may be used" ;;
  esac
  grep -qxF "${PUBKEY}" "${AUTH}" || printf '%s\n' "${PUBKEY}" >> "${AUTH}"
  echo "key accepted: $(ssh-keygen -lf "${TMPKEY}" | awk '{print $2, $NF}')"
fi
chown "${DEPLOY_USER}:${DEPLOY_USER}" "${AUTH}"
chmod 600 "${AUTH}"
HAVE_KEY=0
[ -s "${AUTH}" ] && HAVE_KEY=1

# --- 4. SSH: keys only, second step only -----------------------------------------------
log "SSH: key-only login"
DROPIN=/etc/ssh/sshd_config.d/20-pss-keys-only.conf
BACKUP_DIR=/var/backups/pss-setup
if [ "${HARDEN_SSH}" = "1" ]; then
  [ "${HAVE_KEY}" -eq 1 ] || die "HARDEN_SSH=1 but no key is installed for ${DEPLOY_USER}"
  [ "${VERIFIED_KEY_LOGIN}" = "1" ] \
    || die "HARDEN_SSH=1 needs VERIFIED_KEY_LOGIN=1: log in with the key in a NEW session first"

  # Back up an existing drop-in (content and permissions) BEFORE anything is written.
  # The backup lives outside sshd_config.d, so sshd never reads it.
  install -d -m 700 "${BACKUP_DIR}"
  BACKUP=""
  if [ -e "${DROPIN}" ]; then
    BACKUP="${BACKUP_DIR}/20-pss-keys-only.conf.$(date +%Y%m%d%H%M%S)"
    cp -p "${DROPIN}" "${BACKUP}"
    echo "previous drop-in saved to ${BACKUP}"
  fi

  # Restore the previous state and validate it; never just delete the file.
  restore_dropin() {
    if [ -n "${BACKUP}" ]; then cp -p "${BACKUP}" "${DROPIN}"; else rm -f "${DROPIN}"; fi
    if sshd -t && systemctl reload ssh; then
      echo "rollback: previous drop-in restored and validated"
    else
      echo "ROLLBACK FAILED: check ${DROPIN} and ${BACKUP:-no backup} by hand" >&2
    fi
  }

  printf 'PasswordAuthentication no\nKbdInteractiveAuthentication no\n' > "${DROPIN}"
  chmod 644 "${DROPIN}"
  # Checked BEFORE any reload: sshd -T reads the files as they are on disk now.
  # sshd uses the FIRST value per keyword, so the effective values are checked, not assumed.
  if ! sshd -t; then restore_dropin; die "sshd config is invalid; previous drop-in restored"; fi
  if [ "$(sshd_value passwordauthentication)" != "no" ] \
     || [ "$(sshd_value kbdinteractiveauthentication)" != "no" ]; then
    restore_dropin
    die "effective values are not 'no' (a file with a lower number overrides ours); previous drop-in restored"
  fi
  systemctl reload ssh
  echo "hardened: passwordauthentication=no, kbdinteractiveauthentication=no"
else
  echo "password login left as it is (step 1). Second run: HARDEN_SSH=1 VERIFIED_KEY_LOGIN=1"
fi

# --- 5. Firewall -------------------------------------------------------------------------
log "Firewall (ufw): 22, 80, 443"
apt-get install -y -qq ufw >/dev/null
ufw default deny incoming >/dev/null
ufw default allow outgoing >/dev/null
# SSH is allowed BEFORE ufw is enabled, so the current session is not cut off.
for port in 22 80 443; do ufw allow "${port}/tcp" >/dev/null; done
ufw --force enable >/dev/null

# --- 6. Automatic security updates ---------------------------------------------------------
log "Automatic security updates"
apt-get install -y -qq unattended-upgrades >/dev/null
systemctl enable --now unattended-upgrades >/dev/null

# --- 7. Environment folders -------------------------------------------------------------------
log "Folders under ${APP_ROOT}"
install -d -m 755 "${APP_ROOT}"
for env in ${ENVIRONMENTS}; do
  install -d -m 750 -o "${DEPLOY_USER}" -g "${DEPLOY_USER}" "${APP_ROOT}/${env}"
done

# --- 8. Off-site backup tools and configuration ------------------------------------------------
log "Off-site backup (age, rclone, /srv/pss/offsite)"
apt-get install -y -qq age rclone >/dev/null
install -d -m 700 -o "${DEPLOY_USER}" -g "${DEPLOY_USER}" /srv/pss/offsite
echo "Next: on the server, fill in /srv/pss/offsite/<stack>.env, rclone.conf, and age-recipients.txt"

# --- Summary -----------------------------------------------------------------------------------------
log "Summary"
docker --version
docker compose version
age --version 2>&1 | sed -n 1p
rclone version | sed -n 1p
ufw status | sed -n '1,12p'
printf 'sshd passwordauthentication: %s, kbdinteractiveauthentication: %s\n' \
  "$(sshd_value passwordauthentication)" "$(sshd_value kbdinteractiveauthentication)"
echo "listening sockets (should be only 22, 80, 443 on public addresses):"
ss -ltnH | awk '{print "  " $4}'
ls -ld "${APP_ROOT}"/*
echo "Done. Before the second run, open a NEW session as ${DEPLOY_USER} with the key."
