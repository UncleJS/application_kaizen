#!/usr/bin/env bash
# scripts/teardown.sh — Stop, disable, and remove Kaizen systemd user services
# Usage:
#   bash scripts/teardown.sh          # stop + disable + remove unit files
#   bash scripts/teardown.sh --purge  # also delete named volumes (DATA LOSS)
set -euo pipefail

PURGE=false
[[ "${1:-}" == "--purge" ]] && PURGE=true

QUADLET_DIR="${XDG_CONFIG_HOME:-$HOME/.config}/containers/systemd"

PROJECT_UNITS=(
  kaizen-web.service
  kaizen-api.service
  kaizen-pma.service
  kaizen-dev.service
  kaizen-db.service
  kaizen-pod-pod.service
)

PROJECT_CONTAINERS=(kaizen-web kaizen-api kaizen-pma kaizen-dev kaizen-db)
PROJECT_IMAGES=(localhost/kaizen-dev:latest localhost/kaizen-api:latest localhost/kaizen-web:latest)
PROJECT_VOLUMES=(kaizen-db-data)

echo "==> Stopping services"
for unit in "${PROJECT_UNITS[@]}"; do
  systemctl --user stop "$unit" 2>/dev/null || true
done

echo "==> Disabling and resetting failed units"
for unit in "${PROJECT_UNITS[@]}"; do
  systemctl --user disable "$unit" 2>/dev/null || true
  systemctl --user reset-failed "$unit" 2>/dev/null || true
done

echo "==> Removing containers and pod"
for ctr in "${PROJECT_CONTAINERS[@]}"; do
  podman rm -f "$ctr" 2>/dev/null || true
done
podman pod rm -f kaizen 2>/dev/null || true

echo "==> Removing local images"
for img in "${PROJECT_IMAGES[@]}"; do
  podman image rm -f "$img" 2>/dev/null || true
done

echo "==> Removing Quadlet unit files"
for f in kaizen-web.container kaizen-api.container kaizen-pma.container \
          kaizen-dev.container kaizen-db.container \
          kaizen.pod kaizen-db-data.volume; do
  rm -f "$QUADLET_DIR/$f"
done

echo "==> Reloading systemd user daemon"
systemctl --user daemon-reload

if $PURGE; then
  echo "==> --purge: deleting named volumes (DATA LOSS)"
  for vol in "${PROJECT_VOLUMES[@]}"; do
    podman volume rm -f "$vol" 2>/dev/null || true
  done
  echo "    Volumes deleted."
else
  echo ""
  echo "Named volumes retained (run with --purge to delete):"
  for vol in "${PROJECT_VOLUMES[@]}"; do
    echo "  podman volume rm $vol"
  done
fi

echo ""
echo "==> Teardown complete."
