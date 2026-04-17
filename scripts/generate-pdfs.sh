#!/usr/bin/env bash
# generate-pdfs.sh
#
# Generates all TPS guide + glossary PDFs inside kaizen-dev, then
# copies them out to ./exports/ on the host.
#
# Usage:
#   ./scripts/generate-pdfs.sh

set -euo pipefail

CONTAINER="kaizen-dev"
EXPORTS_DIR="./exports"

echo "▶  Running PDF generation inside ${CONTAINER}…"
podman exec "${CONTAINER}" bun run --filter '@kaizen/web' generate-pdfs

echo "▶  Copying PDFs to host → ${EXPORTS_DIR}/"
mkdir -p "${EXPORTS_DIR}"
podman cp "${CONTAINER}:/app/exports/." "${EXPORTS_DIR}/"

echo "✔  Done. PDFs are in ${EXPORTS_DIR}/"
ls -lh "${EXPORTS_DIR}/"
