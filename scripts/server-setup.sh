#!/usr/bin/env bash
# server-setup.sh - prepares a fresh Ubuntu VPS to run the project with Docker Compose.
#
# What it does (every step is safe to run again; a step that is already done is skipped):
#   1. installs Docker and the Compose plugin from the Ubuntu repositories
#   2. creates the deployment user (key-only login, member of the docker group)
#   3. makes sure SSH accepts keys only (password login off) - but only after a key
#      for the deployment user exists, so you cannot lock yourself out
#   4. firewall (ufw): allows 22, 80 and 443 BEFORE it is switched on
#   5. automatic security updates (unattended-upgrades)
#   6. one folder per environment: /srv/pss/dev and /srv/pss/prod
#
# What it does NOT do: it never touches k3s, WireGuard or other services. To remove a
# previous k3s/WireGuard installation use scripts/server-cleanup-k3s.sh (destructive).
#
# Usage (as root or through sudo):
#   sudo DEPLOY_SSH_PUBKEY="ssh-ed25519 AAAA... deploy@ci" ./server-setup.sh
#   sudo DEPLOY_SSH_PUBKEY_FILE=/path/to/key.pub ./server-setup.sh
#
# DEPLOY_SSH_PUBKEY is a PUBLIC key. Never put a private key or a password in this
# script, in an environment file or in the repository.
#
# Variables (all optional except the public key on the first run):
#   DEPLOY_USER        name of the deployment user              (default: deploy)
#   DEPLOY_SSH_PUBKEY  public key to install for that user
#   DEPLOY_SSH_PUBKEY_FILE  file with that public key
#   APP_ROOT           parent of the environment folders        (default: /srv/pss)
#   ENVIRONMENTS       space separated environment names        (default: "dev prod")
set -euo pipefail

DEPLOY_USER="${DEPLOY_USER:-deploy}"
APP_ROOT="${APP_ROOT:-/srv/pss}"
ENVIRONMENTS="${ENVIRONMENTS:-dev prod}"
export DEBIAN_FRONTEND=noninteractive

log() { printf '\n==> %s\n' "$*"; }
die() { printf 'ERROR: %s\n' "$*" >&2; exit 1; }

[ "$(id -u)" -eq 0 ] || die "run as root (sudo ./server-setup.sh)"
. /etc/os-release
[ "${ID:-}" = "ubuntu" ] || die "this script supports Ubuntu only (found: ${ID:-unknown})"
log "System: ${PRETTY_NAME}"

# --- 1. Docker + Compose plugin -------------------------------------------------
log "Docker and the Compose plugin"
apt-get update -qq
apt-get install -y -qq docker.io docker-compose-v2 curl ca-certificates >/dev/null
systemctl enable --now docker >/dev/null

# --- 2. Deployment user -----------------------------------------------------------
log "Deployment user '${DEPLOY_USER}'"
if ! id "${DEPLOY_USER}" >/dev/null 2>&1; then
  adduser --disabled-password --gecos "" "${DEPLOY_USER}" >/dev/null
fi
usermod -aG docker "${DEPLOY_USER}"   # note: docker group access is root-equivalent
passwd -l "${DEPLOY_USER}" >/dev/null 2>&1 || true   # no password login, ever

PUBKEY="${DEPLOY_SSH_PUBKEY:-}"
if [ -z "${PUBKEY}" ] && [ -n "${DEPLOY_SSH_PUBKEY_FILE:-}" ]; then
  PUBKEY="$(cat "${DEPLOY_SSH_PUBKEY_FILE}")"
fi
HOME_DIR="$(getent passwd "${DEPLOY_USER}" | cut -d: -f6)"
AUTH="${HOME_DIR}/.ssh/authorized_keys"
install -d -m 700 -o "${DEPLOY_USER}" -g "${DEPLOY_USER}" "${HOME_DIR}/.ssh"
touch "${AUTH}"
if [ -n "${PUBKEY}" ]; then
  case "${PUBKEY}" in
    ssh-*|ecdsa-*|sk-*) ;;
    *) die "DEPLOY_SSH_PUBKEY does not look like a public key" ;;
  esac
  grep -qxF "${PUBKEY}" "${AUTH}" || printf '%s\n' "${PUBKEY}" >> "${AUTH}"
fi
chown "${DEPLOY_USER}:${DEPLOY_USER}" "${AUTH}"
chmod 600 "${AUTH}"
HAVE_KEY=0
[ -s "${AUTH}" ] && HAVE_KEY=1

# --- 3. SSH: keys only --------------------------------------------------------------
log "SSH: key-only login"
if [ "${HAVE_KEY}" -eq 1 ]; then
  DROPIN=/etc/ssh/sshd_config.d/20-pss-keys-only.conf
  # sshd uses the FIRST value it reads, files in sshd_config.d are read in name order,
  # so the effective value is checked afterwards instead of assumed.
  if [ "$(sshd -T | awk '$1=="passwordauthentication"{print $2}')" != "no" ]; then
    printf 'PasswordAuthentication no\nKbdInteractiveAuthentication no\n' > "${DROPIN}"
    sshd -t || { rm -f "${DROPIN}"; die "sshd config is invalid, change reverted"; }
    systemctl reload ssh
  fi
  [ "$(sshd -T | awk '$1=="passwordauthentication"{print $2}')" = "no" ] \
    || die "password login is still enabled; a file with a lower number overrides ours"
else
  echo "SKIPPED: no public key for ${DEPLOY_USER}; password login left as it is."
  echo "         Run again with DEPLOY_SSH_PUBKEY set, and test the key login first."
fi

# --- 4. Firewall -------------------------------------------------------------------------
log "Firewall (ufw): 22, 80, 443"
apt-get install -y -qq ufw >/dev/null
ufw default deny incoming >/dev/null
ufw default allow outgoing >/dev/null
# SSH is allowed BEFORE ufw is enabled, so the current session is not cut off.
for port in 22 80 443; do ufw allow "${port}/tcp" >/dev/null; done
ufw --force enable >/dev/null

# --- 5. Automatic security updates ---------------------------------------------------------
log "Automatic security updates"
apt-get install -y -qq unattended-upgrades >/dev/null
systemctl enable --now unattended-upgrades >/dev/null

# --- 6. Environment folders -------------------------------------------------------------------
log "Folders under ${APP_ROOT}"
install -d -m 755 "${APP_ROOT}"
for env in ${ENVIRONMENTS}; do
  install -d -m 750 -o "${DEPLOY_USER}" -g "${DEPLOY_USER}" "${APP_ROOT}/${env}"
done

# --- Summary -----------------------------------------------------------------------------------------
log "Summary"
docker --version
docker compose version
ufw status | sed -n '1,12p'
printf 'sshd passwordauthentication: %s\n' "$(sshd -T | awk '$1=="passwordauthentication"{print $2}')"
ls -ld "${APP_ROOT}"/*
echo "Done. Before closing this session, open a NEW session as ${DEPLOY_USER} with the key."
