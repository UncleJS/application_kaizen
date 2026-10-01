#!/usr/bin/env bash
# Dump the Kaizen database from the running kaizen-db container.
# Usage: bash scripts/backup.sh [output-dir]
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ENV_FILE="${REPO_ROOT}/.env"
# shellcheck disable=SC1090
set -o allexport; source "$ENV_FILE"; set +o allexport

OUT_DIR="${1:-${HOME}/kaizen-backups}"
mkdir -p "$OUT_DIR"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
OUT="${OUT_DIR}/kaizen-${STAMP}.sql"

echo "Stopping kaizen-api so the dump and uploads are one cut."
was_active=0
if systemctl --user is-active --quiet kaizen-api.service; then
  was_active=1
fi
systemctl --user stop kaizen-api.service
if [[ "$was_active" -eq 1 ]]; then
  trap 'systemctl --user start kaizen-api.service' EXIT
fi

podman exec kaizen-db mariadb-dump \
  -uroot -p"${DB_ROOT_PASSWORD}" \
  --single-transaction --routines --triggers \
  "${DB_NAME}" > "$OUT"

echo "Wrote ${OUT}"

UPLOADS="${OUT_DIR}/kaizen-uploads-${STAMP}.tar"
podman volume export kaizen-uploads --output "$UPLOADS"
echo "Wrote ${UPLOADS}"
