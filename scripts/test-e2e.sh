#!/usr/bin/env bash
# scripts/test-e2e.sh
# Run full Playwright E2E suite against a production Next.js build.
# Everything executes inside the kaizen-dev container — nothing on the host.
#
# Usage:
#   ./scripts/test-e2e.sh            # run all tests
#   ./scripts/test-e2e.sh --no-build # skip build step (re-use last build)
#
# Exit code mirrors playwright exit code (0 = all pass/skip, non-zero = failure).

set -euo pipefail

CONTAINER="kaizen-dev"
WEB_DIR="/app/apps/web"
API_PORT=14851
WEB_PORT=14850
PROD_SERVER_PID_FILE="/tmp/kaizen-next-start.pid"

# ── helpers ──────────────────────────────────────────────────────────────────
log()  { echo "[e2e] $*"; }
die()  { echo "[e2e] ERROR: $*" >&2; exit 1; }

# Check container is running
podman inspect "$CONTAINER" --format '{{.State.Status}}' 2>/dev/null | grep -q running \
  || die "Container '$CONTAINER' is not running. Start it with: systemctl --user start kaizen-dev.service"

# ── stop whatever is serving on WEB_PORT ─────────────────────────────────────
log "Stopping any existing Next.js server on port $WEB_PORT..."
podman exec "$CONTAINER" sh -c \
  'kill $(lsof -t -i:'"$WEB_PORT"') 2>/dev/null; sleep 1; kill -9 $(lsof -t -i:'"$WEB_PORT"') 2>/dev/null || true'

# ── optionally build ──────────────────────────────────────────────────────────
if [[ "${1:-}" != "--no-build" ]]; then
  log "Building production bundle..."
  podman exec -e NODE_ENV=production -w "$WEB_DIR" "$CONTAINER" bun run build \
    || die "Build failed — fix TypeScript/build errors first"
  log "Build complete."
else
  log "Skipping build (--no-build flag set)."
fi

# ── start prod server ─────────────────────────────────────────────────────────
log "Starting production Next.js server on port $WEB_PORT..."
podman exec -d -e NODE_ENV=production -w "$WEB_DIR" "$CONTAINER" \
  bunx next start -p "$WEB_PORT"

# Wait for server to be ready (poll /api/health or root page)
log "Waiting for server to be ready..."
for i in $(seq 1 20); do
  if podman exec "$CONTAINER" sh -c \
      "node -e \"require('http').get('http://localhost:$WEB_PORT', r => { process.exit(r.statusCode < 500 ? 0 : 1) }).on('error', () => process.exit(1))\"" \
      2>/dev/null; then
    log "Server is ready (attempt $i)."
    break
  fi
  sleep 1
  [[ $i -eq 20 ]] && die "Server did not come up after 20s"
done

# ── run playwright ────────────────────────────────────────────────────────────
log "Running Playwright tests..."
set +e
podman exec -w "$WEB_DIR" "$CONTAINER" bunx playwright test "$@"
PLAYWRIGHT_EXIT=$?
set -e

# ── restore dev server ────────────────────────────────────────────────────────
log "Stopping production server..."
podman exec "$CONTAINER" sh -c \
  'kill $(lsof -t -i:'"$WEB_PORT"') 2>/dev/null || true'

log "Restoring dev server..."
podman exec -d -w /app "$CONTAINER" bun run dev
log "Dev server restarted."

# ── report ────────────────────────────────────────────────────────────────────
if [[ $PLAYWRIGHT_EXIT -eq 0 ]]; then
  log "All tests passed."
else
  log "Tests FAILED (exit $PLAYWRIGHT_EXIT). See output above."
fi

exit $PLAYWRIGHT_EXIT
