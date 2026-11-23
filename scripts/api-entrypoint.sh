#!/bin/bash
# API container entrypoint. Runs as the non-root bun user (USER in the image).
# The upload volume is owned by bun via the image dir and the :U mount option.
set -euo pipefail

dir="${UPLOAD_DIR:-/var/lib/kaizen/uploads}"
mkdir -p "$dir"
if [[ ! -w "$dir" ]]; then
  echo "ERROR: upload dir ${dir} is not writable by $(id -un)" >&2
  exit 1
fi

cd /app
exec bun run apps/api/src/index.ts
