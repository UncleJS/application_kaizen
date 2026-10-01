#!/usr/bin/env bash
# scripts/teardown.sh — Full teardown of all Kaizen Podman/systemd resources.
#
# Removes: user services, pod, containers, locally built images, installed
# Quadlet unit files.  Named volumes are retained by default (data safe).
#
# Usage:
#   bash scripts/teardown.sh            # Stop + remove services, containers,
#                                       # images, Quadlet installs
#   bash scripts/teardown.sh --purge    # Also delete named volumes
#                                       # ⚠  DESTROYS ALL DATA — irreversible
#
# Order (follows podman-rootless-systemd skill):
#   1. systemctl --user stop     (dev first, pod-pod last)
#   2. systemctl --user disable  (same order)
#   3. podman pod rm -f          (removes pod + its child containers)
#   4. podman rm -f              (belt-and-suspenders on individual containers)
#   5. podman image rm -f        (locally built images only)
#   6. systemctl --user reset-failed
#   7. rm installed Quadlet + unit files from ~/.config/containers/systemd/
#   8. systemctl --user daemon-reload
#   9. [--purge only] podman volume rm -f

set -euo pipefail

# ─── Config ───────────────────────────────────────────────────────────────────

PROJECT="kaizen"
PURGE=false

for arg in "$@"; do
  case "$arg" in
    --purge) PURGE=true ;;
    *)
      echo "Unknown argument: $arg"
      echo "Usage: $0 [--purge]"
      exit 1
      ;;
  esac
done

# Systemd units — timers first, then optional apps, pod last
PROJECT_UNITS=(
  kaizen-backup.timer
  kaizen-auth-cleanup.timer
  kaizen-backup.service
  kaizen-auth-cleanup.service
  kaizen-dev.service
  kaizen-pma.service
  kaizen-caddy.service
  kaizen-web.service
  kaizen-api.service
  kaizen-db.service
  kaizen-pod.service
)

# Individual containers (belt-and-suspenders after pod rm)
PROJECT_CONTAINERS=(
  kaizen-dev
  kaizen-caddy
  kaizen-web
  kaizen-api
  kaizen-pma
  kaizen-db
)

# All locally built images (dev + prod)
PROJECT_IMAGES=(
  localhost/kaizen-dev:latest
  localhost/kaizen-api:latest
  localhost/kaizen-web:latest
)

# Named volumes — only removed with --purge
PROJECT_VOLUMES=(
  kaizen-db-data
  systemd-kaizen-db-data
  kaizen-uploads
  systemd-kaizen-uploads
)

# Quadlet files installed to the containers systemd dir.
# Source files in .quadlet/ are NOT deleted — they stay in version control.
QUADLET_INSTALL_DIR="${XDG_CONFIG_HOME:-$HOME/.config}/containers/systemd"
QUADLET_FILES=(
  kaizen.pod
  kaizen-db.container
  kaizen-db-data.volume
  kaizen-uploads.volume
  kaizen-api.container
  kaizen-web.container
  kaizen-pma.container
  kaizen-caddy.container
  kaizen-dev.container
)

# Plain timers live in the user systemd directory, not the Quadlet dir.
USER_UNIT_DIR="${XDG_CONFIG_HOME:-$HOME/.config}/systemd/user"
USER_UNIT_FILES=(
  kaizen-backup.service
  kaizen-backup.timer
  kaizen-auth-cleanup.service
  kaizen-auth-cleanup.timer
)

# ─── Helpers ──────────────────────────────────────────────────────────────────

log()  { echo "  → $*"; }
warn() { echo "  ⚠  $*"; }

stop_units() {
  echo "1. Stopping systemd units..."
  for unit in "${PROJECT_UNITS[@]}"; do
    if systemctl --user is-active --quiet "$unit" 2>/dev/null; then
      log "stop $unit"
      systemctl --user stop "$unit" 2>/dev/null || true
    else
      log "skip $unit (not active)"
    fi
  done
}

disable_units() {
  echo "2. Disabling systemd units..."
  for unit in "${PROJECT_UNITS[@]}"; do
    systemctl --user disable "$unit" 2>/dev/null || true
    systemctl --user unmask "$unit" 2>/dev/null || true
    log "disabled $unit"
  done
}

remove_runtime() {
  echo "3. Removing pod..."
  podman pod rm -f "$PROJECT" 2>/dev/null \
    && log "pod '$PROJECT' removed" \
    || log "pod '$PROJECT' not found"

  echo "4. Removing individual containers (belt-and-suspenders)..."
  for ctr in "${PROJECT_CONTAINERS[@]}"; do
    podman rm -f "$ctr" 2>/dev/null \
      && log "container '$ctr' removed" \
      || log "container '$ctr' not found"
  done

  echo "5. Removing locally built images..."
  for img in "${PROJECT_IMAGES[@]}"; do
    podman image rm -f "$img" 2>/dev/null \
      && log "image '$img' removed" \
      || log "image '$img' not found"
  done
}

reset_failed() {
  echo "6. Resetting failed unit states..."
  for unit in "${PROJECT_UNITS[@]}"; do
    systemctl --user reset-failed "$unit" 2>/dev/null || true
  done
  log "reset-failed done"
}

remove_unit_files() {
  echo "7. Removing installed unit files..."
  for f in "${QUADLET_FILES[@]}"; do
    target="$QUADLET_INSTALL_DIR/$f"
    if [ -e "$target" ] || [ -L "$target" ]; then
      rm -f "$target"
      log "removed $target"
    else
      log "not found: $target (skipped)"
    fi
  done
  for f in "${USER_UNIT_FILES[@]}"; do
    target="$USER_UNIT_DIR/$f"
    if [ -e "$target" ] || [ -L "$target" ]; then
      rm -f "$target"
      log "removed $target"
    else
      log "not found: $target (skipped)"
    fi
  done
}

daemon_reload() {
  echo "8. Reloading systemd daemon..."
  systemctl --user daemon-reload
  log "daemon-reload done"
}

purge_volumes() {
  echo "9. [--purge] Removing named volumes — DATA WILL BE LOST..."
  for vol in "${PROJECT_VOLUMES[@]}"; do
    podman volume rm -f "$vol" 2>/dev/null \
      && log "volume '$vol' removed" \
      || log "volume '$vol' not found"
  done
}

# ─── Main ─────────────────────────────────────────────────────────────────────

echo ""
echo "╔══════════════════════════════════════════╗"
echo "║  Kaizen — Teardown                       ║"
if $PURGE; then
echo "║  ⚠  --purge: volumes will be deleted     ║"
fi
echo "╚══════════════════════════════════════════╝"
echo ""

stop_units
disable_units
remove_runtime
reset_failed
remove_unit_files
daemon_reload

if $PURGE; then
  purge_volumes
else
  echo ""
  warn "Named volumes were NOT removed (use --purge to destroy data)."
  warn "Volumes retained: ${PROJECT_VOLUMES[*]}"
  warn "To remove manually: podman volume rm ${PROJECT_VOLUMES[*]}"
fi

echo ""
echo "✅ Teardown complete."
echo ""
