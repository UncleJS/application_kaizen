#!/usr/bin/env bash
# scripts/install.sh — Install and start all Kaizen systemd user services via Quadlet
# Usage: bash scripts/install.sh
set -euo pipefail

QUADLET_DIR="${XDG_CONFIG_HOME:-$HOME/.config}/containers/systemd"
REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SOURCE_DIR="${REPO_ROOT}/.quadlet"
ENV_FILE="${REPO_ROOT}/.env"

# Guard: repo-local .env must exist
if [[ ! -f "$ENV_FILE" ]]; then
  echo "ERROR: $ENV_FILE not found. Copy .env.example and fill in secrets:" >&2
  echo "  cp ${REPO_ROOT}/.env.example ${ENV_FILE}" >&2
  exit 1
fi

# Load env vars so we can use passwords in health checks
# shellcheck disable=SC1090
set -o allexport; source "$ENV_FILE"; set +o allexport

echo "==> Syncing Drizzle journal with migration files"
sh "${REPO_ROOT}/scripts/rebuild-journal.sh"

echo "==> Installing Kaizen Quadlet units to $QUADLET_DIR"
mkdir -p "$QUADLET_DIR"

# Copy all Quadlet unit files
cp "$SOURCE_DIR"/*.container "$QUADLET_DIR"/
cp "$SOURCE_DIR"/*.pod       "$QUADLET_DIR"/
cp "$SOURCE_DIR"/*.volume    "$QUADLET_DIR"/

# Patch EnvironmentFile= in copied containers to point at the absolute repo-local .env.
# Source files carry the literal placeholder `__REPO_ROOT__/.env`; install.sh swaps it
# for the absolute path so the systemd-user unit can find the env file at boot.
sed -i "s|EnvironmentFile=__REPO_ROOT__/\.env|EnvironmentFile=${ENV_FILE}|g" "$QUADLET_DIR"/*.container
echo "    EnvironmentFile → ${ENV_FILE}"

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
for i in $(seq 1 40); do
  if podman exec kaizen-db mariadb -u"${DB_USER}" -p"${DB_PASSWORD}" "${DB_NAME}" -e "SELECT 1;" &>/dev/null; then
    echo "    DB is ready (kaizen_app connected OK)."
    break
  fi
  if [ "$i" -eq 40 ]; then
    echo "ERROR: DB did not become ready in time." >&2
    exit 1
  fi
  sleep 3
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
