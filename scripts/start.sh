#!/usr/bin/env bash
# scripts/start.sh: start the installed Kaizen pod, its services and timers.
#
# Usage: scripts/start.sh [-h|--help]
#
# Starting kaizen-pod.service starts every unmasked member: DB (waits until
# healthy), migrate (oneshot), then API, web and Caddy. Run install.sh first.
set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")/.."
# shellcheck source=scripts/common.sh
source scripts/common.sh

usage() { sed -n '2,7p' "$0" | sed 's/^# \{0,1\}//'; }
case "${1:-}" in
  -h|--help) usage; exit 0 ;;
  "") ;;
  *) usage >&2; kz_die "Unknown argument: $1" ;;
esac

[[ -f "${KAIZEN_QUADLET_DIR}/kaizen.pod" ]] || kz_die "Kaizen is not installed. Run scripts/install.sh first."
[[ -f "$KAIZEN_API_ENV" ]] || kz_die "${KAIZEN_API_ENV} is missing. Run scripts/install.sh first."
[[ -f "$KAIZEN_CADDY_ENV" ]] || kz_die "${KAIZEN_CADDY_ENV} is missing. Run scripts/install.sh first."

kz_log "Starting ${KAIZEN_POD_UNIT}"
systemctl --user start "$KAIZEN_POD_UNIT"
# The pod only Wants its members. Start the app tier explicitly so this call
# waits for it and fails loudly when migrate or the API fails.
systemctl --user start "$KAIZEN_API_UNIT" "$KAIZEN_WEB_UNIT" "$KAIZEN_CADDY_UNIT"

kz_log "Starting timers"
for t in "${KAIZEN_TIMERS[@]}"; do
  systemctl --user start "$t" 2>/dev/null || kz_warn "could not start $t"
done

kz_log "Kaizen is running:"
kz_print_urls
