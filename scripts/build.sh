#!/usr/bin/env bash
# scripts/build.sh: build or rebuild the Kaizen container images with rootless podman.
#
# Usage: scripts/build.sh [-h|--help] [api] [web] [caddy] [dev]
#   With no names, all four images are built.
#
# Images: localhost/kaizen-api, kaizen-web, kaizen-caddy, kaizen-dev (all :latest).
# Every image and build stage carries the label io.github.unclejs.project=kaizen.
# Running services keep the old image until scripts/restart.sh.
set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")/.."
# shellcheck source=scripts/common.sh
source scripts/common.sh

usage() { sed -n '2,10p' "$0" | sed 's/^# \{0,1\}//'; }

targets=()
for arg in "$@"; do
  case "$arg" in
    -h|--help) usage; exit 0 ;;
    api|web|caddy|dev) targets+=("$arg") ;;
    *) usage >&2; kz_die "Unknown argument: $arg" ;;
  esac
done
[[ ${#targets[@]} -eq 0 ]] && targets=(api web caddy dev)

command -v podman >/dev/null || kz_die "podman is not installed"

build_one() {
  local name="$1" file image
  case "$name" in
    api)   file=container/Containerfile.api;   image="$KAIZEN_IMAGE_API" ;;
    web)   file=container/Containerfile.web;   image="$KAIZEN_IMAGE_WEB" ;;
    caddy) file=container/Containerfile.caddy; image="$KAIZEN_IMAGE_CADDY" ;;
    dev)   file=container/Containerfile.dev;   image="$KAIZEN_IMAGE_DEV" ;;
  esac
  kz_log "Building ${image} from ${file}"
  podman build --label "$KAIZEN_LABEL" -f "$file" -t "$image" .
}

kz_log "Syncing the Drizzle journal with the migration files"
bash scripts/rebuild-journal.sh

for t in "${targets[@]}"; do
  build_one "$t"
done

# Untagged stage images are kept as build cache; uninstall.sh removes them.
kz_log "Build complete: ${targets[*]}"
