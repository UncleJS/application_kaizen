#!/usr/bin/env bash
# scripts/test-e2e.sh: run the Playwright E2E suite against a production Vite
# build, inside the kaizen-dev container. Nothing runs on the host.
#
# Usage: scripts/test-e2e.sh [-h|--help] [--no-build] [playwright args...]
#   --no-build  reuse the last build in apps/web/dist inside the container
#
# The Vite dev server on 14850 is stopped, `vite preview` serves the build on
# the same port (the dev API's CORS allowlist), then the dev server is started
# again. Exit code mirrors Playwright's.
set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")/.."
# shellcheck source=scripts/common.sh
source scripts/common.sh

usage() { sed -n '2,11p' "$0" | sed 's/^# \{0,1\}//'; }

BUILD=1
pw_args=()
for arg in "$@"; do
  case "$arg" in
    -h|--help) usage; exit 0 ;;
    --no-build) BUILD=0 ;;
    *) pw_args+=("$arg") ;;
  esac
done

CONTAINER="$KAIZEN_DEV_CONTAINER"
WEB_DIR="/app/apps/web"
WEB_PORT="$KAIZEN_PORT_DEV_WEB"
API_URL="http://localhost:${KAIZEN_PORT_DEV_API}"
PID_FILE="/tmp/kaizen-vite-preview.pid"

[[ "$(podman inspect --format '{{.State.Running}}' "$CONTAINER" 2>/dev/null)" == "true" ]] \
  || kz_die "${CONTAINER} is not running. Start it: systemctl --user unmask ${KAIZEN_DEV_UNIT} && systemctl --user start ${KAIZEN_DEV_UNIT}"

# Kill processes in the container whose command line matches $1 (no procps needed).
# shellcheck disable=SC2016  # expanded inside the container
kill_matching() {
  podman exec "$CONTAINER" sh -c '
    for p in /proc/[0-9]*; do
      pid=${p#/proc/}
      [ "$pid" = "$$" ] && continue
      cmd=$(tr "\0" " " < "$p/cmdline" 2>/dev/null) || continue
      case "$cmd" in *"$1"*) kill "$pid" 2>/dev/null || true ;; esac
    done' sh "$1"
}

wait_http() {
  local url="$1" i
  for i in $(seq 1 30); do
    if podman exec "$CONTAINER" bun /app/scripts/health-http.ts "$url" 2>/dev/null; then
      return 0
    fi
    sleep 1
  done
  return 1
}

restore_dev() {
  kz_log "Stopping vite preview"
  # shellcheck disable=SC2016
  podman exec "$CONTAINER" sh -c '[ -f "$1" ] && kill "$(cat "$1")" 2>/dev/null; rm -f "$1"' sh "$PID_FILE" || true
  kz_log "Starting the Vite dev server again"
  podman exec -d -w "$WEB_DIR" "$CONTAINER" bun run dev || kz_warn "could not restart the dev server"
}

if [[ "$BUILD" -eq 1 ]]; then
  kz_log "Building the production bundle (VITE_API_URL=${API_URL})"
  podman exec -e NODE_ENV=production -e "VITE_API_URL=${API_URL}" -w "$WEB_DIR" "$CONTAINER" bun run build \
    || kz_die "build failed; fix TypeScript/build errors first"
else
  kz_log "Skipping the build (--no-build)"
fi

kz_log "Stopping the Vite dev server on ${WEB_PORT}"
kill_matching "vite --host --port ${WEB_PORT}"
sleep 1
trap restore_dev EXIT

kz_log "Starting vite preview on ${WEB_PORT}"
# shellcheck disable=SC2016
podman exec -d -w "$WEB_DIR" "$CONTAINER" sh -c \
  'echo $$ > "$1"; exec bunx vite preview --host 0.0.0.0 --port "$2" --strictPort' sh "$PID_FILE" "$WEB_PORT"
wait_http "http://127.0.0.1:${WEB_PORT}/" || kz_die "vite preview did not come up on ${WEB_PORT}"

kz_log "Running Playwright"
set +e
# Run the runner under real Node (/usr/bin/node), not Bun's node shim: under
# Bun the runner misses the worker's exit after a failed test and hangs.
podman exec -e "PLAYWRIGHT_BASE_URL=http://localhost:${WEB_PORT}" -w "$WEB_DIR" "$CONTAINER" \
  /usr/bin/node node_modules/.bin/playwright test "${pw_args[@]}"
rc=$?
set -e

if [[ $rc -eq 0 ]]; then kz_log "All tests passed."; else kz_log "Tests FAILED (exit ${rc})."; fi
exit "$rc"
