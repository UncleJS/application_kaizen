#!/usr/bin/env bash
# scripts/uninstall.sh: remove everything Kaizen created to build and run its pod.
#
# Usage: scripts/uninstall.sh [-h|--help] [--purge] [--remove-quadlets]
#   --purge            also delete the volumes (kaizen-db-data, kaizen-uploads, kaizen-caddy-data)
#                      and the backups in ~/kaizen-backups. DESTROYS ALL DATA.
#   --remove-quadlets  also delete the installed units from
#                      ~/.config/containers/systemd and ~/.config/systemd/user
#
# Default: stops the services and timers, resets failed units, removes the pod,
# containers, built images (with their stage/dangling layers), the base images
# pulled for Kaizen (unless another container uses them), and ~/.config/kaizen.
# Volumes and Quadlet units are kept; the kept Kaizen units are masked
# (systemctl --user mask) so the next login or boot does not start them, and
# install.sh unmasks them. --remove-quadlets removes the masks with the units.
# Linger is left on (other services may use it).
# Ends with a leftover check; exits 1 if anything that should be gone remains.
set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")/.."
# shellcheck source=scripts/common.sh
source scripts/common.sh

usage() { sed -n '2,18p' "$0" | sed 's/^# \{0,1\}//'; }

PURGE=0
REMOVE_QUADLETS=0
for arg in "$@"; do
  case "$arg" in
    -h|--help)         usage; exit 0 ;;
    --purge)           PURGE=1 ;;
    --remove-quadlets) REMOVE_QUADLETS=1 ;;
    *) usage >&2; kz_die "Unknown argument: $arg" ;;
  esac
done

kept=()
skipped=()

# ─── 1. Services ──────────────────────────────────────────────────────────────
kz_log "Stopping services and timers"
for u in "${KAIZEN_ALL_UNITS[@]}"; do
  systemctl --user stop "$u" 2>/dev/null || true
done
for t in "${KAIZEN_TIMERS[@]}"; do
  systemctl --user disable "$t" 2>/dev/null || true
done
# Persistent masks (kaizen-dev, kaizen-pma, or every unit after an earlier
# default uninstall) and runtime masks from an interrupted install are
# symlinks under $HOME / $XDG_RUNTIME_DIR. Kept units are masked again in step 7.
for u in "${KAIZEN_ALL_UNITS[@]}"; do
  systemctl --user unmask "$u" >/dev/null 2>&1 || true
  systemctl --user unmask --runtime "$u" >/dev/null 2>&1 || true
done
systemctl --user reset-failed "${KAIZEN_ALL_UNITS[@]}" 2>/dev/null || true
# Transient units (podman healthcheck timers) for our containers.
while read -r u; do
  if [[ -n "$u" ]]; then systemctl --user reset-failed "$u" 2>/dev/null || true; fi
done < <(systemctl --user list-units --all --no-legend --plain 'kaizen*' 2>/dev/null | awk '$3=="failed"{print $1}')

# ─── 2. Pod and containers ────────────────────────────────────────────────────
kz_log "Removing the pod and containers"
podman pod rm -f --ignore "$KAIZEN_POD" >/dev/null
for c in "${KAIZEN_CONTAINERS[@]}"; do
  podman rm -f --ignore "$c" >/dev/null
done
# Anything else labelled as ours (seed and cleanup jobs, build containers).
podman ps -a -q --filter "label=${KAIZEN_LABEL}" | xargs -r podman rm -f >/dev/null
podman pod ls -q --filter "label=${KAIZEN_LABEL}" | xargs -r podman pod rm -f >/dev/null
# Leftover buildah working containers from an interrupted build.
podman ps -a --external --format '{{.ID}} {{.Image}}' 2>/dev/null \
  | awk '$2 ~ /kaizen/ {print $1}' | xargs -r podman rm -f >/dev/null 2>&1 || true

# ─── 3. Images ────────────────────────────────────────────────────────────────
kz_log "Removing built images and their build layers"
for img in "${KAIZEN_BUILT_IMAGES[@]}"; do
  podman image rm -f --ignore "$img" >/dev/null
done
# Every stage of every Containerfile carries the label, so this catches
# the untagged intermediate images (build cache) too.
podman images -a -q --filter "label=${KAIZEN_LABEL}" | sort -u | xargs -r podman image rm -f >/dev/null 2>&1 || true
podman image prune -f --filter "label=${KAIZEN_LABEL}" >/dev/null 2>&1 || true

kz_log "Removing base images pulled for Kaizen (if no other container uses them)"
for img in "${KAIZEN_BASE_IMAGES[@]}"; do
  podman image exists "$img" || continue
  users="$(podman ps -a --filter "ancestor=${img}" --format '{{.Names}}' | paste -sd, -)"
  if [[ -n "$users" ]]; then
    skipped+=("image ${img} (used by: ${users})")
    continue
  fi
  if podman image rm "$img" >/dev/null 2>&1; then
    kz_info "removed ${img}"
  else
    skipped+=("image ${img} (podman refused to remove it)")
  fi
done

# ─── 4. Networks and secrets ──────────────────────────────────────────────────
for n in "${KAIZEN_NETWORKS[@]}"; do podman network rm -f "$n" >/dev/null 2>&1 || true; done
podman network ls -q --filter "label=${KAIZEN_LABEL}" | xargs -r podman network rm -f >/dev/null 2>&1 || true
for s in "${KAIZEN_SECRETS[@]}"; do podman secret rm "$s" >/dev/null 2>&1 || true; done

# ─── 5. Files under $HOME ─────────────────────────────────────────────────────
kz_log "Removing ${KAIZEN_ENV_DIR}"
rm -rf "$KAIZEN_ENV_DIR"

# ─── 6. Volumes (--purge) ─────────────────────────────────────────────────────
if [[ "$PURGE" -eq 1 ]]; then
  kz_log "--purge: removing volumes and backups. Data is destroyed."
  for v in "${KAIZEN_VOLUMES[@]}" "${KAIZEN_LEGACY_VOLUMES[@]}"; do
    podman volume rm -f "$v" >/dev/null 2>&1 && kz_info "removed volume ${v}" || true
  done
  podman volume ls -q --filter "label=${KAIZEN_LABEL}" | xargs -r podman volume rm -f >/dev/null
  if [[ -d "$KAIZEN_BACKUP_DIR" ]]; then
    rm -rf "$KAIZEN_BACKUP_DIR"
    kz_info "removed ${KAIZEN_BACKUP_DIR}"
  fi
else
  kept+=("volumes: ${KAIZEN_VOLUMES[*]} (use --purge to delete)")
  if [[ -d "$KAIZEN_BACKUP_DIR" ]]; then
    kept+=("backups: ${KAIZEN_BACKUP_DIR} (use --purge to delete)")
  fi
fi

# ─── 7. Units (--remove-quadlets) ─────────────────────────────────────────────
if [[ "$REMOVE_QUADLETS" -eq 1 ]]; then
  kz_log "--remove-quadlets: removing installed unit files"
  for f in "${KAIZEN_QUADLET_FILES[@]}"; do
    rm -f "${KAIZEN_QUADLET_DIR}/${f}"
  done
  for f in "${KAIZEN_PLAIN_UNIT_FILES[@]}"; do
    rm -f "${KAIZEN_USER_UNIT_DIR}/${f}"
  done
  # Timer enable symlinks.
  rm -f "${KAIZEN_USER_UNIT_DIR}"/timers.target.wants/kaizen-*.timer
  rmdir "${KAIZEN_USER_UNIT_DIR}/timers.target.wants" 2>/dev/null || true
  systemctl --user daemon-reload
  systemctl --user reset-failed "${KAIZEN_ALL_UNITS[@]}" 2>/dev/null || true
else
  kept+=("Quadlet units in ${KAIZEN_QUADLET_DIR} and timers in ${KAIZEN_USER_UNIT_DIR} (use --remove-quadlets to delete)")
  systemctl --user daemon-reload || true
  # The kept units still say WantedBy=default.target. Mask them (persistent
  # symlinks to /dev/null in ~/.config/systemd/user) so the next login or boot
  # does not try to start a pod whose images and env files are gone. The
  # timers are plain unit files there, cannot be masked, and are disabled above.
  kz_log "Masking the kept Kaizen units"
  systemctl --user mask "${KAIZEN_GENERATED_UNITS[@]}" >/dev/null
  systemctl --user daemon-reload || true
  kept+=("masks on ${KAIZEN_GENERATED_UNITS[*]} (scripts/install.sh unmasks them; --remove-quadlets removes them)")
fi

# ─── 8. Leftover check ────────────────────────────────────────────────────────
kz_log "Checking for leftovers"
leftovers=()
add_left() { local what="$1" list="$2"; [[ -n "$list" ]] && leftovers+=("${what}: $(echo "$list" | paste -sd' ' -)"); return 0; }
name_re='^(kaizen|systemd-kaizen)'

add_left "containers" "$( { podman ps -a --format '{{.Names}}' | grep -E "$name_re"; podman ps -a --filter "label=${KAIZEN_LABEL}" --format '{{.Names}}'; } | sort -u || true)"
add_left "pods" "$( { podman pod ls --format '{{.Name}}' | grep -E "$name_re"; podman pod ls --filter "label=${KAIZEN_LABEL}" --format '{{.Name}}'; } | sort -u || true)"
add_left "images" "$( { podman images --format '{{.Repository}}:{{.Tag}}' | grep -E '^localhost/kaizen-'; podman images -a --filter "label=${KAIZEN_LABEL}" --format '{{.ID}}'; } | sort -u || true)"
add_left "networks" "$( { podman network ls --format '{{.Name}}' | grep -E "$name_re"; podman network ls --filter "label=${KAIZEN_LABEL}" --format '{{.Name}}'; } | sort -u || true)"
add_left "secrets" "$(podman secret ls --format '{{.Name}}' | grep -E "$name_re" || true)"
vols="$( { podman volume ls --format '{{.Name}}' | grep -E "$name_re"; podman volume ls --filter "label=${KAIZEN_LABEL}" --format '{{.Name}}'; } | sort -u || true)"
if [[ "$PURGE" -eq 1 ]]; then add_left "volumes" "$vols"; fi
units="$(ls -1 "$KAIZEN_QUADLET_DIR" "$KAIZEN_USER_UNIT_DIR" 2>/dev/null | grep -E '^kaizen' | sort -u || true)"
if [[ "$REMOVE_QUADLETS" -eq 1 ]]; then add_left "unit files" "$units"; fi
active="$(systemctl --user list-units --all --no-legend --plain 'kaizen*' 2>/dev/null | awk '$3=="active"||$3=="failed"||$3=="activating"{print $1}' || true)"
add_left "active or failed units" "$active"
if [[ -e "$KAIZEN_ENV_DIR" ]]; then leftovers+=("files: ${KAIZEN_ENV_DIR}"); fi
if [[ "$PURGE" -eq 1 && -e "$KAIZEN_BACKUP_DIR" ]]; then leftovers+=("files: ${KAIZEN_BACKUP_DIR}"); fi

echo
for k in "${kept[@]}"; do kz_info "kept: ${k}"; done
for s in "${skipped[@]}"; do kz_info "skipped: ${s}"; done
kz_info "linger was left as it is (loginctl disable-linger \"\$USER\" turns it off if nothing else needs it)"

if [[ ${#leftovers[@]} -gt 0 ]]; then
  echo
  kz_warn "leftovers found:"
  for l in "${leftovers[@]}"; do printf '    %s\n' "$l" >&2; done
  exit 1
fi
kz_log "Uninstall complete; no leftovers."
