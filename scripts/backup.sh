#!/usr/bin/env bash
# scripts/backup.sh: dump the Kaizen database and export the uploads volume.
#
# Usage: scripts/backup.sh [-h|--help] [output-dir]
#   output-dir defaults to $KAIZEN_BACKUP_DIR or ~/kaizen-backups.
#   BACKUP_KEEP_DAYS (default 14) deletes kaizen-*.sql / kaizen-uploads-*.tar
#   older than that many days from output-dir. 0 keeps everything.
#
# The API keeps running: mariadb-dump --single-transaction takes a consistent
# InnoDB snapshot. Files are written as *.partial and renamed only when complete.
# Run by kaizen-backup.timer daily.
set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")/.."
# shellcheck source=scripts/common.sh
source scripts/common.sh

usage() { sed -n '2,12p' "$0" | sed 's/^# \{0,1\}//'; }
case "${1:-}" in
  -h|--help) usage; exit 0 ;;
esac
[[ $# -le 1 ]] || { usage >&2; kz_die "too many arguments"; }

umask 077
OUT_DIR="${1:-$KAIZEN_BACKUP_DIR}"
KEEP_DAYS="${BACKUP_KEEP_DAYS:-14}"
[[ "$KEEP_DAYS" =~ ^[0-9]+$ ]] || kz_die "BACKUP_KEEP_DAYS must be a whole number"

podman container exists "$KAIZEN_DB_CONTAINER" \
  && [[ "$(podman inspect --format '{{.State.Running}}' "$KAIZEN_DB_CONTAINER")" == "true" ]] \
  || kz_die "${KAIZEN_DB_CONTAINER} is not running"

mkdir -p "$OUT_DIR"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
SQL="${OUT_DIR}/kaizen-${STAMP}.sql"
TAR="${OUT_DIR}/kaizen-uploads-${STAMP}.tar"
trap 'rm -f "${SQL}.partial" "${TAR}.partial"' EXIT

kz_log "Dumping the database to ${SQL}"
# Root password from the container's own env via MYSQL_PWD; never in argv.
# shellcheck disable=SC2016  # expanded inside the container
podman exec "$KAIZEN_DB_CONTAINER" sh -c \
  'export MYSQL_PWD="$MARIADB_ROOT_PASSWORD"; exec mariadb-dump -uroot --single-transaction --routines --triggers --events --hex-blob "$MARIADB_DATABASE"' \
  > "${SQL}.partial"
# A complete dump ends with this marker; a truncated one does not.
tail -n 1 "${SQL}.partial" | grep -q '^-- Dump completed' || kz_die "dump looks incomplete; kept the previous backups"
mv -f "${SQL}.partial" "$SQL"

kz_log "Exporting the uploads volume to ${TAR}"
podman volume export kaizen-uploads --output "${TAR}.partial"
mv -f "${TAR}.partial" "$TAR"

if [[ "$KEEP_DAYS" -gt 0 ]]; then
  kz_log "Removing backups older than ${KEEP_DAYS} days from ${OUT_DIR}"
  find "$OUT_DIR" -maxdepth 1 -type f \
    \( -name 'kaizen-*.sql' -o -name 'kaizen-uploads-*.tar' -o -name 'kaizen-*.partial' \) \
    -mtime +"$KEEP_DAYS" -print -delete
fi
kz_log "Backup complete: ${SQL}"
