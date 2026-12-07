#!/usr/bin/env bash
# server-cleanup-k3s.sh - DESTRUCTIVE: removes k3s (Kubernetes) and the WireGuard
# interface wg0 from the VPS, together with their data (including any database that
# lives in a k3s volume). Meant for a VPS that was set up with k3s earlier and is now
# reused for Docker Compose (see server-setup.sh).
#
# It does not touch SSH, ufw rules for 22/80/443, fail2ban, unattended-upgrades or users.
#
# Usage:  sudo ./server-cleanup-k3s.sh --yes
# Without --yes it only prints what it would remove.
set -euo pipefail

[ "$(id -u)" -eq 0 ] || { echo "run as root" >&2; exit 1; }
YES=0; [ "${1:-}" = "--yes" ] && YES=1

run() { if [ "${YES}" -eq 1 ]; then echo "+ $*"; "$@" || true; else echo "[dry-run] $*"; fi; }

echo "== k3s"
if [ -x /usr/local/bin/k3s-uninstall.sh ]; then
  run /usr/local/bin/k3s-uninstall.sh      # official uninstaller, when present
else
  run systemctl disable --now k3s
  [ -x /usr/local/bin/k3s-killall.sh ] && run /usr/local/bin/k3s-killall.sh
  run pkill -f containerd-shim
  run bash -c 'mount | awk "/\/var\/lib\/(kubelet|rancher)/{print \$3}" | sort -r | xargs -r umount'
  run rm -f /etc/systemd/system/k3s.service /etc/systemd/system/k3s.service.env
  run systemctl daemon-reload
  run rm -rf /var/lib/rancher /etc/rancher /var/lib/kubelet /var/lib/cni /etc/cni /run/k3s
  run rm -f /usr/local/bin/k3s /usr/local/bin/kubectl /usr/local/bin/crictl /usr/local/bin/ctr
  run rm -f /usr/local/bin/helm
  for nic in cni0 flannel.1; do run ip link delete "${nic}"; done
fi

echo "== WireGuard wg0"
run systemctl disable --now wg-quick@wg0
run rm -f /etc/wireguard/wg0.conf
# remove the firewall rules that belonged to WireGuard
run ufw --force delete allow 51820/udp
run ufw --force delete allow in on wg0 to any port 8443 proto tcp

echo
echo "Leftover iptables chains from k3s disappear after a reboot: sudo reboot"
[ "${YES}" -eq 1 ] || echo "(dry run: nothing was changed; pass --yes to execute)"
