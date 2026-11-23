#!/usr/bin/env bash
# scripts/restore.sh: restore a backup.sh dump (and its uploads archive) into the pod.
#
# Usage: scripts/restore.sh [-h|--help] [--yes] <kaizen-YYYYmmddTHHMMSSZ.sql>
#   --yes  skip the confirmation prompt
#
# Steps: confirm, take a safety backup to <backup dir>/pre-restore, stop the
# API, recreate the database from the dump, empty the kaizen-uploads volume and
# import the sibling kaizen-uploads-<stamp>.tar when present, re-run the migrate job so an older
# dump is brought up to the current schema, then start the API.
# If any step fails, the API is started again on exit.
set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")/.."
# shellcheck source=scripts/common.sh
source scripts/common.sh

usage() { sed -n '2,12p' "$0" | sed 's/^# \{0,1\}//'; }

ASSUME_YES=0
SQL=""
for arg in "$@"; do
  case "$arg" in
    -h|--help) usage; exit 0 ;;
    -y|--yes)  ASSUME_YES=1 ;;
    -*) usage >&2; kz_die "Unknown option: $arg" ;;
    *) [[ -z "$SQL" ]] || kz_die "only one dump file"; SQL="$arg" ;;
  esac
done
[[ -n "$SQL" && -f "$SQL" ]] || { usage >&2; kz_die "dump file not found: ${SQL:-<none>}"; }
tail -n 1 "$SQL" | grep -q '^-- Dump completed' || kz_die "${SQL} looks truncated (no 'Dump completed' marker)"

dir="$(cd "$(dirname "$SQL")" && pwd)"
base="$(basename "$SQL")"
stamp="${base#kaizen-}"
stamp="${stamp%.sql}"
UPLOADS="${dir}/kaizen-uploads-${stamp}.tar"

[[ "$(podman inspect --format '{{.State.Running}}' "$KAIZEN_DB_CONTAINER" 2>/dev/null)" == "true" ]] \
  || kz_die "${KAIZEN_DB_CONTAINER} is not running (scripts/start.sh)"

echo "This replaces the Kaizen database with ${SQL}"
if [[ -f "$UPLOADS" ]]; then echo "and imports uploads from ${UPLOADS}"; fi
if [[ "$ASSUME_YES" -ne 1 ]]; then
  read -r -p "Type 'restore' to continue: " answer
  [[ "$answer" == "restore" ]] || kz_die "aborted"
fi

kz_log "Taking a safety backup first"
bash scripts/backup.sh "${KAIZEN_BACKUP_DIR}/pre-restore"

api_was_active=0
kz_unit_active "$KAIZEN_API_UNIT" && api_was_active=1
restart_api() {
  local rc=$?
  if [[ $rc -ne 0 && "$api_was_active" -eq 1 ]]; then
    kz_warn "restore failed (exit ${rc}); starting ${KAIZEN_API_UNIT} again"
    kz_warn "the safety backup is in ${KAIZEN_BACKUP_DIR}/pre-restore"
    systemctl --user start "$KAIZEN_API_UNIT" || true
  fi
}
trap restart_api EXIT

kz_log "Stopping the API"
systemctl --user stop "$KAIZEN_API_UNIT"

# Root password from the container's own env via MYSQL_PWD; never in argv.
kz_log "Recreating the database"
# Grants on db.* live in mysql.db and survive DROP DATABASE.
# shellcheck disable=SC2016  # expanded inside the container
podman exec "$KAIZEN_DB_CONTAINER" sh -c \
  'export MYSQL_PWD="$MARIADB_ROOT_PASSWORD"; exec mariadb -uroot -e "DROP DATABASE IF EXISTS \`$MARIADB_DATABASE\`; CREATE DATABASE \`$MARIADB_DATABASE\`;"'

kz_log "Loading ${SQL}"
# shellcheck disable=SC2016  # expanded inside the container
podman exec -i "$KAIZEN_DB_CONTAINER" sh -c \
  'export MYSQL_PWD="$MARIADB_ROOT_PASSWORD"; exec mariadb -uroot "$MARIADB_DATABASE"' < "$SQL"

if [[ -f "$UPLOADS" ]]; then
  # podman volume import extracts over what is there, so files uploaded after
  # the backup would survive. Empty the volume first with a throwaway
  # container (named volume only, labelled, removed on exit). The API, the
  # only writer, is stopped above.
  kz_log "Emptying the kaizen-uploads volume"
  podman run --rm \
    --label "$KAIZEN_LABEL" \
    --user 0 \
    --entrypoint sh \
    -v kaizen-uploads:/uploads:Z \
    "$KAIZEN_IMAGE_API" \
    -c 'find /uploads -mindepth 1 -delete'
  kz_log "Importing uploads from ${UPLOADS}"
  podman volume import kaizen-uploads "$UPLOADS"
else
  kz_warn "no uploads archive at ${UPLOADS}; database restored without photos"
fi

kz_log "Running migrations on the restored data"
systemctl --user restart "$KAIZEN_MIGRATE_UNIT"

kz_log "Starting the API"
systemctl --user start "$KAIZEN_API_UNIT"
trap - EXIT
kz_log "Restore complete. kaizen-api is running."
