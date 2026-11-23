#!/usr/bin/env bash
# scripts/generate-pdfs.sh: generate the TPS guide and glossary PDFs inside
# kaizen-dev, then copy them to <repo>/exports/ on the host.
#
# Usage: scripts/generate-pdfs.sh [-h|--help]
# Needs a running kaizen-dev (systemctl --user unmask kaizen-dev.service && systemctl --user start kaizen-dev.service).
set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")/.."
# shellcheck source=scripts/common.sh
source scripts/common.sh

usage() { sed -n '2,6p' "$0" | sed 's/^# \{0,1\}//'; }
case "${1:-}" in
  -h|--help) usage; exit 0 ;;
  "") ;;
  *) usage >&2; kz_die "Unknown argument: $1" ;;
esac

EXPORTS_DIR="${KAIZEN_REPO_ROOT}/exports"

[[ "$(podman inspect --format '{{.State.Running}}' "$KAIZEN_DEV_CONTAINER" 2>/dev/null)" == "true" ]] \
  || kz_die "${KAIZEN_DEV_CONTAINER} is not running"

kz_log "Running PDF generation inside ${KAIZEN_DEV_CONTAINER}"
podman exec "$KAIZEN_DEV_CONTAINER" bun run --filter '@kaizen/web' generate-pdfs

kz_log "Copying PDFs to ${EXPORTS_DIR}/"
mkdir -p "$EXPORTS_DIR"
podman cp "${KAIZEN_DEV_CONTAINER}:/app/exports/." "${EXPORTS_DIR}/"

kz_log "Done. PDFs are in ${EXPORTS_DIR}/"
ls -lh "${EXPORTS_DIR}/"
