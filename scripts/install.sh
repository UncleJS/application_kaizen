#!/usr/bin/env bash
# scripts/install.sh — Install and start all Kaizen systemd user services via Quadlet
# Usage: bash scripts/install.sh [--with-pma] [--with-demo]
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

require_secret() {
  local name="$1"
  local value="${!name:-}"
  if [[ -z "$value" || "$value" == replace_with_* || "$value" == change-me* ]]; then
    echo "ERROR: ${name} is missing or still a placeholder in ${ENV_FILE}" >&2
    exit 1
  fi
}

require_secret JWT_SECRET
require_secret DB_PASSWORD
require_secret DB_ROOT_PASSWORD
require_secret MARIADB_PASSWORD
require_secret MARIADB_ROOT_PASSWORD

if [[ ${#JWT_SECRET} -lt 32 ]]; then
  echo "ERROR: JWT_SECRET must be at least 32 characters" >&2
  exit 1
fi

if [[ "${MARIADB_PASSWORD}" != "${DB_PASSWORD}" || "${MARIADB_ROOT_PASSWORD}" != "${DB_ROOT_PASSWORD}" ]]; then
  echo "ERROR: MARIADB_PASSWORD must equal DB_PASSWORD, and MARIADB_ROOT_PASSWORD must equal DB_ROOT_PASSWORD" >&2
  exit 1
fi

WITH_PMA=0
WITH_DEMO=0
for arg in "$@"; do
  case "$arg" in
    --with-pma)  WITH_PMA=1 ;;
    --with-demo) WITH_DEMO=1 ;;
    *)
      echo "Unknown argument: $arg" >&2
      echo "Usage: $0 [--with-pma] [--with-demo]" >&2
      exit 1
      ;;
  esac
done

echo "==> Syncing Drizzle journal with migration files"
sh "${REPO_ROOT}/scripts/rebuild-journal.sh"

echo "==> Installing Kaizen Quadlet units to $QUADLET_DIR"
mkdir -p "$QUADLET_DIR"

# Copy all Quadlet unit files
cp "$SOURCE_DIR"/*.container "$QUADLET_DIR"/
cp "$SOURCE_DIR"/*.pod       "$QUADLET_DIR"/
cp "$SOURCE_DIR"/*.volume    "$QUADLET_DIR"/
cp "$SOURCE_DIR"/*.service   "$QUADLET_DIR"/ 2>/dev/null || true
cp "$SOURCE_DIR"/*.timer     "$QUADLET_DIR"/ 2>/dev/null || true

# Patch EnvironmentFile= in copied containers to point at the absolute repo-local .env.
# Source files carry the literal placeholder `__REPO_ROOT__/.env`; install.sh swaps it
# for the absolute path so the systemd-user unit can find the env file at boot.
sed -i "s|EnvironmentFile=__REPO_ROOT__/\.env|EnvironmentFile=${ENV_FILE}|g" "$QUADLET_DIR"/*.container
sed -i "s|__REPO_ROOT__|${REPO_ROOT}|g" "$QUADLET_DIR"/*.container "$QUADLET_DIR"/*.service 2>/dev/null || true
echo "    EnvironmentFile → ${ENV_FILE}"

echo "==> Reloading systemd user daemon"
systemctl --user daemon-reload

echo "==> Building images"
podman build -f container/Containerfile.dev -t localhost/kaizen-dev:latest . || exit 1
podman build -f container/Containerfile.web -t localhost/kaizen-web:latest . || exit 1
podman build -f container/Containerfile.api -t localhost/kaizen-api:latest . || exit 1

echo "==> Keeping optional units from starting with the pod"
systemctl --user mask kaizen-dev.service
if [[ "$WITH_PMA" -eq 1 ]]; then
  systemctl --user unmask kaizen-pma.service || true
else
  systemctl --user stop kaizen-pma.service || true
  systemctl --user disable kaizen-pma.service || true
  systemctl --user mask kaizen-pma.service
fi

echo "==> Starting services (pod first, then db → api → web → caddy)"
systemctl --user start kaizen-db-data-volume.service  || true
systemctl --user enable --now kaizen-pod.service
systemctl --user enable --now kaizen-db.service
systemctl --user enable --now kaizen-api.service
systemctl --user enable --now kaizen-web.service
systemctl --user enable --now kaizen-caddy.service
if [[ "$WITH_PMA" -eq 1 ]]; then
  echo "==> Starting phpMyAdmin (bound to 127.0.0.1 only)"
  systemctl --user enable --now kaizen-pma.service
fi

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

echo "==> Granting app user DML only..."
podman exec kaizen-db mariadb -uroot -p"${DB_ROOT_PASSWORD}" -e "GRANT SELECT, INSERT, UPDATE, DELETE ON \`${DB_NAME}\`.* TO '${DB_USER}'@'%'; FLUSH PRIVILEGES;" || exit 1

echo "==> Seeding database..."
SEED_DEMO_VALUE=false
if [[ "$WITH_DEMO" -eq 1 ]]; then
  SEED_DEMO_VALUE=true
fi
podman exec -e "SEED_DEMO=${SEED_DEMO_VALUE}" kaizen-api bun run packages/db/src/seed/index.ts || exit 1

echo "==> Enabling linger and backup timers"
loginctl enable-linger "$USER"
systemctl --user enable --now kaizen-backup.timer || true
systemctl --user enable --now kaizen-auth-cleanup.timer || true

echo ""
echo "==> Kaizen is running:"
echo "    Open the app : https://localhost:14857"
echo "    Swagger      : https://localhost:14857/api/docs"
echo "    Loopback web : http://127.0.0.1:14853"
echo "    Loopback API : http://127.0.0.1:14854"
if [[ "$WITH_PMA" -eq 1 ]]; then
  echo "    phpMyAdmin   : http://127.0.0.1:14855  (manual login)"
fi
echo ""
echo "    DB port is NOT published."
echo "    Demo seed: SEED_DEMO=${SEED_DEMO_VALUE} (only with --with-demo)."
echo ""
