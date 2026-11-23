#!/usr/bin/env bash
# scripts/restart.sh: stop, then start Kaizen (stop.sh then start.sh).
# Use it after scripts/build.sh so the services run the new images.
# The migrate job runs again before the API comes up.
#
# Usage: scripts/restart.sh [-h|--help]
set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")/.."

usage() { sed -n '2,6p' "$0" | sed 's/^# \{0,1\}//'; }
case "${1:-}" in
  -h|--help) usage; exit 0 ;;
  "") ;;
  *) usage >&2; echo "ERROR: Unknown argument: $1" >&2; exit 1 ;;
esac

bash scripts/stop.sh
bash scripts/start.sh
