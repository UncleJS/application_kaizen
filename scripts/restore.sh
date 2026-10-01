#!/usr/bin/env bash
# Restore a mariadb-dump into the running kaizen-db container.
# Usage: bash scripts/restore.sh backups/kaizen-YYYYMMDDTHHMMSSZ.sql
set -euo pipefail

if [[ $# -ne 1 || ! -f "$1" ]]; then
  echo "Usage: bash scripts/restore.sh <dump.sql>" >&2
  exit 1
fi

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ENV_FILE="${REPO_ROOT}/.env"
# shellcheck disable=SC1090
set -o allexport; source "$ENV_FILE"; set +o allexport

echo "Restoring $1 into ${DB_NAME}. This overwrites current rows."
podman exec -i kaizen-db mariadb -uroot -p"${DB_ROOT_PASSWORD}" "${DB_NAME}" < "$1"
echo "Restore complete. Restart kaizen-api if it was mid-request."
