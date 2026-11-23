#!/usr/bin/env bash
# scripts/rebuild-journal.sh — keep packages/db/drizzle/meta/_journal.json in
# sync with the *.sql migration files.
#
# Drizzle's migrator reads meta/_journal.json to decide which migrations to run.
# The project hand-writes migrations, so the journal is committed and this
# script is a safety net: scan packages/db/drizzle/[0-9]*.sql, preserve any
# existing "when" timestamps for known tags, and re-emit the file. Idempotent.
#
# Bash + awk only, no Bun/Node required on the host.
#
# Usage: scripts/rebuild-journal.sh [-h|--help]

set -euo pipefail

if [[ "${1:-}" == "-h" || "${1:-}" == "--help" ]]; then
  sed -n '2,13p' "$0" | sed 's/^# \{0,1\}//'
  exit 0
fi

REPO_ROOT="$(CDPATH='' cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$REPO_ROOT"
DRIZZLE_DIR="$REPO_ROOT/packages/db/drizzle"
META_DIR="$DRIZZLE_DIR/meta"
JOURNAL="$META_DIR/_journal.json"

mkdir -p "$META_DIR"

TMP_MAP="$(mktemp)"
trap 'rm -f "$TMP_MAP" "${JOURNAL}.tmp"' EXIT

# 1. Build tag→when map from the existing journal (if any) so we preserve
#    original timestamps for migrations that are already recorded.
if [ -f "$JOURNAL" ]; then
  awk '
    /"when":/ { w = $0; sub(/.*"when":[[:space:]]*/, "", w); sub(/[^0-9].*/, "", w) }
    /"tag":/  { t = $0; sub(/.*"tag":[[:space:]]*"/, "", t); sub(/".*/, "", t); print t "\t" w }
  ' "$JOURNAL" > "$TMP_MAP"
fi

NOW_MS="$(date +%s)000"
NEW_JOURNAL="${JOURNAL}.tmp"

# 2. Emit a fresh journal with one entry per migration file, in filename order.
{
  printf '{\n  "version": "6",\n  "dialect": "mysql",\n  "entries": [\n'
  idx=0
  for sql in "$DRIZZLE_DIR"/[0-9]*.sql; do
    [ -f "$sql" ] || continue
    tag="$(basename "$sql" .sql)"
    when="$(awk -v t="$tag" -F'\t' '$1==t {print $2; exit}' "$TMP_MAP")"
    [ -z "$when" ] && when="$NOW_MS"
    if [ "$idx" -gt 0 ]; then
      printf ',\n'
    fi
    printf '    {\n      "idx": %d,\n      "version": "5",\n      "when": %s,\n      "tag": "%s",\n      "breakpoints": true\n    }' "$idx" "$when" "$tag"
    idx=$((idx + 1))
  done
  printf '\n  ]\n}\n'
} > "$NEW_JOURNAL"

mv "$NEW_JOURNAL" "$JOURNAL"

entries="$(grep -c '"idx"' "$JOURNAL" || true)"
echo "    journal synced: $entries migration entries"
