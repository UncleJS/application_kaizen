#!/usr/bin/env bash
# scripts/install.sh — Install and start all Kaizen systemd user services via Quadlet
# Usage: bash scripts/install.sh
set -euo pipefail

QUADLET_DIR="${XDG_CONFIG_HOME:-$HOME/.config}/containers/systemd"
SOURCE_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)/.quadlet"

echo "==> Installing Kaizen Quadlet units to $QUADLET_DIR"
mkdir -p "$QUADLET_DIR"

# Copy all Quadlet unit files
cp "$SOURCE_DIR"/*.container "$QUADLET_DIR"/
cp "$SOURCE_DIR"/*.pod       "$QUADLET_DIR"/
cp "$SOURCE_DIR"/*.volume    "$QUADLET_DIR"/

echo "==> Reloading systemd user daemon"
systemctl --user daemon-reload

echo "==> Starting services (pod first, then db → api → web → pma)"
systemctl --user start kaizen-db-data-volume.service  || true
systemctl --user start kaizen-pod-pod.service
systemctl --user start kaizen-db.service
systemctl --user start kaizen-api.service
systemctl --user start kaizen-web.service
systemctl --user start kaizen-pma.service

echo ""
echo "==> Kaizen is running:"
echo "    Web frontend : http://localhost:14853"
echo "    API          : http://localhost:14854"
echo "    phpMyAdmin   : http://localhost:14855  (manual login, no auto-login)"
echo "    Swagger docs : http://localhost:14854/docs"
echo ""
echo "    DB port is NOT published — access via phpMyAdmin only."
echo ""
echo "Tip: enable linger so services survive logout:"
echo "    loginctl enable-linger \$USER"
