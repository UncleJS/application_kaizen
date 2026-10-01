#!/usr/bin/env bash
# Restore a mariadb-dump and the matching uploads archive into the running pod.
# Usage: bash scripts/restore.sh ~/kaizen-backups/kaizen-YYYYMMDDTHHMMSSZ.sql
# A sibling kaizen-uploads-YYYYMMDDTHHMMSSZ.tar is restored when it exists.
set -euo pipefail

if [[ $# -ne 1 || ! -f "$1" ]]; then
  echo "Usage: bash scripts/restore.sh <dump.sql>" >&2
  exit 1
fi

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ENV_FILE="${REPO_ROOT}/.env"
# shellcheck disable=SC1090
set -o allexport; source "$ENV_FILE"; set +o allexport

SQL="$1"
dir="$(cd "$(dirname "$SQL")" && pwd)"
base="$(basename "$SQL")"
stamp="${base#kaizen-}"
stamp="${stamp%.sql}"
UPLOADS="${dir}/kaizen-uploads-${stamp}.tar"

echo "Stopping kaizen-api so systemd does not restart it during restore."
systemctl --user stop kaizen-api.service

echo "Restoring $SQL into ${DB_NAME}."
podman exec -i kaizen-db mariadb -uroot -p"${DB_ROOT_PASSWORD}" "${DB_NAME}" < "$SQL"

if [[ -f "$UPLOADS" ]]; then
  echo "Restoring uploads from $UPLOADS."
  podman volume import kaizen-uploads "$UPLOADS"
else
  echo "No uploads archive at $UPLOADS. Database restored without photos."
fi

systemctl --user start kaizen-api.service
echo "Restore complete. kaizen-api is running."
