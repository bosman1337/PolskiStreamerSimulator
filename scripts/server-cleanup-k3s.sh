#!/usr/bin/env bash
# server-cleanup-k3s.sh - DESTRUCTIVE: removes k3s (Kubernetes) and the WireGuard
# interface wg0 from the VPS, together with their data (including any database that
# lives in a k3s volume). Meant for a VPS that was set up with k3s earlier and is now
# reused for Docker Compose (see server-setup.sh).
#
# It does not touch SSH, Docker, ufw rules for 22/80/443, fail2ban, unattended-upgrades
# or users. Every step is conditional: it runs only when the thing it removes is present.
#
# Usage:  sudo ./server-cleanup-k3s.sh          # dry run, prints what would be removed
#         sudo ./server-cleanup-k3s.sh --yes    # executes
set -euo pipefail

[ "$(id -u)" -eq 0 ] || { echo "run as root" >&2; exit 1; }
YES=0; [ "${1:-}" = "--yes" ] && YES=1

# run CMD...: prints it; executes it only with --yes. A failing step is reported, not hidden.
run() {
  if [ "${YES}" -eq 1 ]; then
    echo "+ $*"
    "$@" || echo "  (step failed or already gone: $*)"
  else
    echo "[dry-run] $*"
  fi
}
exists() { [ -e "$1" ] || [ -L "$1" ]; }
# a k3s-owned binary: a regular file or a symlink whose real target is k3s
is_k3s_link() { [ "$(readlink -f "$1" 2>/dev/null)" = "/usr/local/bin/k3s" ]; }

echo "== k3s"
if exists /usr/local/bin/k3s; then
  if [ -x /usr/local/bin/k3s-uninstall.sh ]; then
    # the official uninstaller removes exactly what k3s installed
    run /usr/local/bin/k3s-uninstall.sh
  else
    if systemctl list-unit-files k3s.service >/dev/null 2>&1; then
      run systemctl disable --now k3s
    fi
    [ -x /usr/local/bin/k3s-killall.sh ] && run /usr/local/bin/k3s-killall.sh
    # unmount only k3s' own kubelet/rancher paths (not Docker's, which live in /var/lib/docker)
    run bash -c 'mount | awk "/\/var\/lib\/(kubelet|rancher\/k3s)/{print \$3}" | sort -r | xargs -r umount'
    for unit in /etc/systemd/system/k3s.service /etc/systemd/system/k3s.service.env; do
      exists "${unit}" && run rm -f "${unit}"
    done
    run systemctl daemon-reload
    for dir in /var/lib/rancher/k3s /etc/rancher/k3s /var/lib/kubelet /var/lib/cni /etc/cni/net.d /run/k3s; do
      exists "${dir}" && run rm -rf "${dir}"
    done
    run rm -f /usr/local/bin/k3s
    for tool in kubectl crictl ctr; do
      f="/usr/local/bin/${tool}"
      if exists "${f}" && is_k3s_link "${f}"; then run rm -f "${f}"; fi
    done
    # CNI interfaces from k3s only (never docker0 or any other bridge)
    for nic in cni0 flannel.1; do
      ip link show "${nic}" >/dev/null 2>&1 && run ip link delete "${nic}"
    done
  fi
else
  echo "k3s not installed (/usr/local/bin/k3s missing): nothing to do"
fi

echo "== WireGuard wg0"
if systemctl list-unit-files 'wg-quick@*' 2>/dev/null | grep -q '^wg-quick@wg0'; then
  run systemctl disable --now wg-quick@wg0
else
  echo "wg-quick@wg0 not installed: nothing to disable"
fi
exists /etc/wireguard/wg0.conf && run rm -f /etc/wireguard/wg0.conf
# only the firewall rules that belonged to WireGuard; a missing rule is reported, not an error
run ufw --force delete allow 51820/udp
run ufw --force delete allow in on wg0 to any port 8443 proto tcp

echo
echo "Leftover iptables chains from k3s disappear after a reboot: sudo reboot"
[ "${YES}" -eq 1 ] || echo "(dry run: nothing was changed; pass --yes to execute)"
