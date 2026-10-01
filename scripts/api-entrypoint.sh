#!/bin/sh
# Root entry so the upload volume can be chowned, then drop to bun.
set -eu
dir="${UPLOAD_DIR:-/var/lib/kaizen/uploads}"
mkdir -p "$dir"
chown -R bun:bun "$dir"
exec su -s /bin/sh bun -c 'exec bun run apps/api/src/index.ts'
