#!/usr/bin/env bash
# scripts/stop.sh: stop the Kaizen timers, services and pod. Data is kept.
#
# Usage: scripts/stop.sh [-h|--help]
set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")/.."
# shellcheck source=scripts/common.sh
source scripts/common.sh

usage() { sed -n '2,4p' "$0" | sed 's/^# \{0,1\}//'; }
case "${1:-}" in
  -h|--help) usage; exit 0 ;;
  "") ;;
  *) usage >&2; kz_die "Unknown argument: $1" ;;
esac

kz_log "Stopping timers"
for t in "${KAIZEN_TIMERS[@]}"; do
  systemctl --user stop "$t" 2>/dev/null || true
done

kz_log "Stopping ${KAIZEN_POD_UNIT} (all members are bound to it)"
systemctl --user stop "$KAIZEN_POD_UNIT" 2>/dev/null || true
# Members are BindsTo= the pod; stop any that are still around (e.g. a failed pod start).
for u in "${KAIZEN_ALL_UNITS[@]}"; do
  case "$u" in *.timer|*-volume.service) continue ;; esac
  if kz_unit_active "$u"; then
    systemctl --user stop "$u" || true
  fi
done
kz_log "Kaizen stopped."
