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

echo "==> Building images"
podman build -f container/Containerfile.dev -t localhost/kaizen-dev:latest . || exit 1
podman build -f container/Containerfile.web -t localhost/kaizen-web:latest . || exit 1
podman build -f container/Containerfile.api -t localhost/kaizen-api:latest . || exit 1

echo "==> Starting services (pod first, then db → api → web → pma)"
systemctl --user start kaizen-db-data-volume.service  || true
systemctl --user start kaizen-pod.service
systemctl --user start kaizen-db.service
systemctl --user start kaizen-api.service
systemctl --user start kaizen-web.service
systemctl --user start kaizen-pma.service

echo "==> Waiting for DB to be ready..."
for i in $(seq 1 30); do
  if podman exec kaizen-db mariadb-admin ping -u root --silent 2>/dev/null; then
    echo "    DB is ready."
    break
  fi
  if [ "$i" -eq 30 ]; then
    echo "ERROR: DB did not become ready in time." >&2
    exit 1
  fi
  sleep 2
done

echo "==> Running database migrations..."
podman exec -e DB_ROOT_USER=root kaizen-api bun run packages/db/src/migrate.ts || exit 1

echo "==> Seeding database..."
podman exec kaizen-api bun run packages/db/src/seed/index.ts || exit 1

echo "==> Enabling linger (services survive logout)"
loginctl enable-linger "$USER"

echo ""
echo "==> Kaizen is running:"
echo "    Web frontend : http://localhost:14853"
echo "    API          : http://localhost:14854"
echo "    phpMyAdmin   : http://localhost:14855  (manual login, no auto-login)"
echo "    Swagger docs : http://localhost:14854/docs"
echo ""
echo "    DB port is NOT published — access via phpMyAdmin only."
echo ""
