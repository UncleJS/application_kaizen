#!/usr/bin/env bash
# scripts/install.sh: install Kaizen as rootless Podman Quadlet user services and start it.
#
# Usage: scripts/install.sh [-h|--help] [--with-pma] [--with-demo] [--no-build]
#   --with-pma   also run phpMyAdmin on http://127.0.0.1:14855 (manual login)
#   --with-demo  seed the demo tenant, test users and sample data (SEED_DEMO=true)
#   --no-build   reuse the images that are already built
#
# Steps: check prerequisites, build images, derive ~/.config/kaizen/{db,api,jobs,dev,caddy}.env
# from the repo .env (mode 0600), copy quadlet/ units to ~/.config/containers/systemd
# (plain timers to ~/.config/systemd/user), daemon-reload, unmask the units a
# default uninstall masked, then start in order: DB (healthy, root password
# checked) -> migrate -> app-user password + grants -> seed -> API -> web -> Caddy.
# Safe to re-run; a changed DB_PASSWORD in .env is applied to MariaDB.
set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")/.."
# shellcheck source=scripts/common.sh
source scripts/common.sh

usage() { sed -n '2,14p' "$0" | sed 's/^# \{0,1\}//'; }

WITH_PMA=0
WITH_DEMO=0
DO_BUILD=1
for arg in "$@"; do
  case "$arg" in
    -h|--help)   usage; exit 0 ;;
    --with-pma)  WITH_PMA=1 ;;
    --with-demo) WITH_DEMO=1 ;;
    --no-build)  DO_BUILD=0 ;;
    *) usage >&2; kz_die "Unknown argument: $arg" ;;
  esac
done

# ─── Prerequisites ────────────────────────────────────────────────────────────
kz_log "Checking prerequisites"
command -v podman >/dev/null || kz_die "podman is not installed"
[[ "$(id -u)" -ne 0 ]] || kz_die "run as your normal user, not root"
[[ "$(podman info --format '{{.Host.Security.Rootless}}' 2>/dev/null)" == "true" ]] \
  || kz_die "podman is not running rootless"
systemctl --user show-environment >/dev/null 2>&1 \
  || kz_die "no systemd user session (log in normally, or check XDG_RUNTIME_DIR)"
[[ -f "$KAIZEN_ENV_FILE" ]] || kz_die "${KAIZEN_ENV_FILE} not found. Copy .env.example to .env and fill in the secrets."

# ─── Read the repo .env without executing it ──────────────────────────────────
# Same rules as podman --env-file: KEY=value per line, # comments, no expansion.
# One pair of matching outer quotes is stripped.
declare -A ENV=()
while IFS= read -r line || [[ -n "$line" ]]; do
  line="${line%$'\r'}"
  [[ "$line" =~ ^[[:space:]]*(#|$) ]] && continue
  [[ "$line" =~ ^[[:space:]]*(export[[:space:]]+)?([A-Za-z_][A-Za-z0-9_]*)=(.*)$ ]] || continue
  key="${BASH_REMATCH[2]}"
  val="${BASH_REMATCH[3]}"
  if [[ "$val" =~ ^\"(.*)\"$ || "$val" =~ ^\'(.*)\'$ ]]; then
    val="${BASH_REMATCH[1]}"
  fi
  ENV["$key"]="$val"
done < "$KAIZEN_ENV_FILE"

env_get() { printf '%s' "${ENV[$1]:-${2:-}}"; }

require_secret() {
  local name="$1" value
  value="$(env_get "$name")"
  if [[ -z "$value" || "$value" == replace_with* || "$value" == change-me* ]]; then
    kz_die "${name} is missing or still a placeholder in ${KAIZEN_ENV_FILE}"
  fi
}

require_secret JWT_SECRET
require_secret SUPER_ADMIN_EMAIL
require_secret SUPER_ADMIN_PASSWORD
require_secret DB_PASSWORD
require_secret DB_ROOT_PASSWORD
[[ ${#ENV[JWT_SECRET]} -ge 32 ]] || kz_die "JWT_SECRET must be at least 32 characters"

DB_NAME="$(env_get DB_NAME kaizen)"
DB_USER="$(env_get DB_USER kaizen_app)"
DB_PASSWORD="$(env_get DB_PASSWORD)"
DB_ROOT_PASSWORD="$(env_get DB_ROOT_PASSWORD)"
[[ "$DB_NAME" =~ ^[A-Za-z0-9_]+$ ]] || kz_die "DB_NAME may only contain letters, digits and _"
[[ "$DB_USER" =~ ^[A-Za-z0-9_]+$ ]] || kz_die "DB_USER may only contain letters, digits and _"
[[ "$DB_USER" != "root" ]] || kz_die "DB_USER must not be root"
# Older .env files also carry MARIADB_*; they must agree with DB_*.
declare -A DERIVED=(
  [MARIADB_DATABASE]="$DB_NAME" [MARIADB_USER]="$DB_USER"
  [MARIADB_PASSWORD]="$DB_PASSWORD" [MARIADB_ROOT_PASSWORD]="$DB_ROOT_PASSWORD"
)
for m in "${!DERIVED[@]}"; do
  if [[ -n "${ENV[$m]:-}" && "${ENV[$m]}" != "${DERIVED[$m]}" ]]; then
    kz_die "${m} in .env differs from its DB_* value. Remove ${m}; install derives it."
  fi
done
for k in "${!ENV[@]}"; do
  [[ "${ENV[$k]}" != *$'\n'* ]] || kz_die "${k} contains a newline"
done

# Percent-encode a URL userinfo component.
urlencode() {
  local LC_ALL=C
  local s="$1" out="" c i
  for (( i = 0; i < ${#s}; i++ )); do
    c="${s:i:1}"
    case "$c" in
      [A-Za-z0-9._~-]) out+="$c" ;;
      *) out+="$(printf '%%%02X' "'$c")" ;;
    esac
  done
  printf '%s' "$out"
}

SEED_DEMO=false
if [[ "$WITH_DEMO" -eq 1 ]]; then SEED_DEMO=true; fi

# ─── Derived env files (umask 077) ────────────────────────────────────────────
write_env() {
  local file="$1"; shift
  local tmp="${file}.tmp"
  : > "$tmp"
  local kv
  for kv in "$@"; do printf '%s\n' "$kv" >> "$tmp"; done
  mv -f "$tmp" "$file"
}

# Remember db.env so a changed one can restart a running kaizen-db below
# (backup.sh and restore.sh read the root password from its environment).
db_env_before="$(cat "$KAIZEN_DB_ENV" 2>/dev/null | sha256sum || true)"

kz_log "Writing derived env files to ${KAIZEN_ENV_DIR} (mode 0600)"
(
  umask 077
  mkdir -p "$KAIZEN_ENV_DIR"
  chmod 700 "$KAIZEN_ENV_DIR"

  # Proxy secret: generated once, then reused so re-runs keep it stable.
  if [[ ! -s "$KAIZEN_PROXY_SECRET_FILE" ]]; then
    head -c 32 /dev/urandom | od -An -tx1 | tr -d ' \n' > "${KAIZEN_PROXY_SECRET_FILE}.tmp"
    mv -f "${KAIZEN_PROXY_SECRET_FILE}.tmp" "$KAIZEN_PROXY_SECRET_FILE"
  fi
  chmod 600 "$KAIZEN_PROXY_SECRET_FILE"
  proxy_secret="$(cat "$KAIZEN_PROXY_SECRET_FILE")"
  [[ "$proxy_secret" =~ ^[0-9a-f]{64}$ ]] || kz_die "${KAIZEN_PROXY_SECRET_FILE} is malformed; delete it and re-run"

  app_url="mysql://$(urlencode "$DB_USER"):$(urlencode "$DB_PASSWORD")@127.0.0.1:3306/${DB_NAME}"
  root_url="mysql://root:$(urlencode "$DB_ROOT_PASSWORD")@127.0.0.1:3306/${DB_NAME}"

  # MariaDB container only.
  write_env "$KAIZEN_DB_ENV" \
    "MARIADB_DATABASE=${DB_NAME}" \
    "MARIADB_USER=${DB_USER}" \
    "MARIADB_PASSWORD=${DB_PASSWORD}" \
    "MARIADB_ROOT_PASSWORD=${DB_ROOT_PASSWORD}"

  # Long-running API and the auth cleanup job: app user only, no root or
  # super-admin secrets.
  api_lines=(
    "DB_NAME=${DB_NAME}"
    "DB_USER=${DB_USER}"
    "DB_PASSWORD=${DB_PASSWORD}"
    "DATABASE_URL=${app_url}"
    "JWT_SECRET=${ENV[JWT_SECRET]}"
    "JWT_EXPIRES_IN_SECONDS=$(env_get JWT_EXPIRES_IN_SECONDS 28800)"
  )
  for k in LOG_LEVEL API_URL UPLOAD_TENANT_QUOTA_MB DB_POOL_MAX; do
    if [[ -n "${ENV[$k]:-}" ]]; then api_lines+=("${k}=${ENV[$k]}"); fi
  done
  write_env "$KAIZEN_API_ENV" "${api_lines[@]}" "KAIZEN_PROXY_SECRET=${proxy_secret}"

  # Caddy: only the proxy secret it sends as X-Kaizen-Proxy.
  write_env "$KAIZEN_CADDY_ENV" "KAIZEN_PROXY_SECRET=${proxy_secret}"

  # Migrate and seed jobs: the API settings plus root and super-admin secrets.
  jobs_lines=("${api_lines[@]}"
    "MIGRATE_DATABASE_URL=${root_url}"
    "DB_ROOT_USER=root"
    "DB_ROOT_PASSWORD=${DB_ROOT_PASSWORD}"
    "SUPER_ADMIN_EMAIL=${ENV[SUPER_ADMIN_EMAIL]}"
    "SUPER_ADMIN_PASSWORD=${ENV[SUPER_ADMIN_PASSWORD]}"
    "SEED_DEMO=${SEED_DEMO}"
  )
  if [[ "$SEED_DEMO" == true ]]; then
    for k in $(printf '%s\n' "${!ENV[@]}" | grep '^TEST_' | sort || true); do
      jobs_lines+=("${k}=${ENV[$k]}")
    done
  fi
  if [[ -n "${ENV[SUPER_ADMIN_TENANT_SLUG]:-}" ]]; then
    jobs_lines+=("SUPER_ADMIN_TENANT_SLUG=${ENV[SUPER_ADMIN_TENANT_SLUG]}")
  fi
  write_env "$KAIZEN_JOBS_ENV" "${jobs_lines[@]}"

  # kaizen-dev (masked by default): a full copy of the repo .env.
  dev_lines=()
  for k in $(printf '%s\n' "${!ENV[@]}" | sort); do
    dev_lines+=("${k}=${ENV[$k]}")
  done
  if [[ -z "${ENV[DATABASE_URL]:-}" ]]; then dev_lines+=("DATABASE_URL=${app_url}"); fi
  # The dev API and the API tests use it to send a trusted client address.
  dev_lines+=("KAIZEN_PROXY_SECRET=${proxy_secret}")
  write_env "$KAIZEN_DEV_ENV" "${dev_lines[@]}"
)
kz_info "db.env   -> kaizen-db"
kz_info "api.env  -> kaizen-api, kaizen-auth-cleanup"
kz_info "jobs.env -> kaizen-migrate, seed"
kz_info "dev.env  -> kaizen-dev"
kz_info "caddy.env -> kaizen-caddy (proxy secret)"

# ─── Images ───────────────────────────────────────────────────────────────────
if [[ "$DO_BUILD" -eq 1 ]]; then
  bash scripts/build.sh
else
  for img in "${KAIZEN_BUILT_IMAGES[@]}"; do
    podman image exists "$img" || kz_die "${img} is missing; run without --no-build"
  done
fi

# ─── Units ────────────────────────────────────────────────────────────────────
kz_log "Installing Quadlet units to ${KAIZEN_QUADLET_DIR}"
mkdir -p "$KAIZEN_QUADLET_DIR" "$KAIZEN_USER_UNIT_DIR"
for f in "${KAIZEN_QUADLET_FILES[@]}"; do
  install -m 0644 "${KAIZEN_QUADLET_SRC}/${f}" "${KAIZEN_QUADLET_DIR}/${f}"
done
kz_log "Installing timers to ${KAIZEN_USER_UNIT_DIR}"
for f in "${KAIZEN_PLAIN_UNIT_FILES[@]}"; do
  install -m 0644 "${KAIZEN_QUADLET_SRC}/${f}" "${KAIZEN_USER_UNIT_DIR}/${f}"
  # Placeholder substitution only on the copies just installed.
  sed -i "s|__REPO_ROOT__|${KAIZEN_REPO_ROOT}|g" "${KAIZEN_USER_UNIT_DIR}/${f}"
done

# Keep the app tier from starting with the pod until migrate, grants and seed
# are done. Runtime masks live under $XDG_RUNTIME_DIR and vanish on reboot;
# the trap removes them even when a later step fails.
unmask_app_tier() {
  systemctl --user unmask --runtime "${KAIZEN_APP_UNITS[@]}" >/dev/null 2>&1 || true
  systemctl --user daemon-reload || true
}
trap unmask_app_tier EXIT

kz_log "Reloading the systemd user manager"
systemctl --user daemon-reload

# A default uninstall masks the kept units persistently. Lift those masks;
# kaizen-dev and kaizen-pma are masked again below unless requested.
kz_log "Unmasking the Kaizen units"
systemctl --user unmask "${KAIZEN_GENERATED_UNITS[@]}" >/dev/null 2>&1 || true
systemctl --user daemon-reload

kz_log "Stopping the app tier for the upgrade"
for u in "$KAIZEN_CADDY_UNIT" "$KAIZEN_WEB_UNIT" "$KAIZEN_API_UNIT" "$KAIZEN_PMA_UNIT" "$KAIZEN_MIGRATE_UNIT"; do
  systemctl --user stop "$u" 2>/dev/null || true
done
systemctl --user mask --runtime "${KAIZEN_APP_UNITS[@]}" >/dev/null
systemctl --user daemon-reload

# kaizen-dev stays masked (persistent) unless the developer unmasks it.
systemctl --user mask "$KAIZEN_DEV_UNIT" >/dev/null 2>&1 || true
if [[ "$WITH_PMA" -eq 1 ]]; then
  systemctl --user unmask "$KAIZEN_PMA_UNIT" >/dev/null 2>&1 || true
else
  systemctl --user mask "$KAIZEN_PMA_UNIT" >/dev/null 2>&1 || true
fi

# ─── Ordered start ────────────────────────────────────────────────────────────
if kz_unit_active "$KAIZEN_DB_UNIT" && [[ "$(sha256sum < "$KAIZEN_DB_ENV")" != "$db_env_before" ]]; then
  kz_log "db.env changed; restarting kaizen-db to pick it up"
  systemctl --user restart "$KAIZEN_DB_UNIT"
fi
kz_log "Starting the database (waits until healthy)"
# Pulls in the pod. The pod Wants all members, but the app tier is masked.
systemctl --user start "$KAIZEN_DB_UNIT"
for i in $(seq 1 60); do
  if [[ "$(podman inspect --format '{{.State.Health.Status}}' "$KAIZEN_DB_CONTAINER" 2>/dev/null)" == "healthy" ]]; then
    kz_info "kaizen-db is healthy"
    break
  fi
  if [[ "$i" -eq 60 ]]; then kz_die "kaizen-db did not become healthy (journalctl --user -u ${KAIZEN_DB_UNIT})"; fi
  sleep 3
done

# Runs mariadb inside kaizen-db as root with DB_ROOT_PASSWORD from .env.
# The password reaches the container through MYSQL_PWD in podman's own
# environment (-e NAME without a value), never through argv.
db_root_sql() {
  MYSQL_PWD="$DB_ROOT_PASSWORD" podman exec -i -e MYSQL_PWD "$KAIZEN_DB_CONTAINER" mariadb -uroot "$@"
}

# Escape a value for a single-quoted SQL string literal.
sql_quote() {
  local v="$1"
  v="${v//\\/\\\\}"
  v="${v//\'/\'\'}"
  printf '%s' "$v"
}

kz_log "Checking the MariaDB root password"
# MariaDB keeps the passwords it was initialised with; the MARIADB_* env only
# applies to an empty data volume. A rotated DB_ROOT_PASSWORD is not applied.
if ! root_err="$(db_root_sql -e 'SELECT 1' </dev/null 2>&1 >/dev/null)"; then
  if [[ "$root_err" == *"Access denied"* ]]; then
    kz_die "$(cat <<MSG
DB_ROOT_PASSWORD in .env does not match the root password stored in the
kaizen-db-data volume. MariaDB only reads MARIADB_ROOT_PASSWORD when the volume
is first initialised, so changing it in .env does not change it in MariaDB.
Fix it one of two ways, then re-run scripts/install.sh:
  a) put the previous DB_ROOT_PASSWORD back in .env, or
  b) change it in MariaDB first (enter the OLD password at the prompt):
       podman exec -it ${KAIZEN_DB_CONTAINER} mariadb -uroot -p
       ALTER USER 'root'@'localhost' IDENTIFIED BY '<new>';
       ALTER USER 'root'@'%' IDENTIFIED BY '<new>';
MSG
)"
  fi
  kz_die "cannot log in to MariaDB as root: ${root_err}"
fi

kz_log "Running database migrations (${KAIZEN_MIGRATE_UNIT})"
systemctl --user start "$KAIZEN_MIGRATE_UNIT" \
  || kz_die "migrate failed (journalctl --user -u ${KAIZEN_MIGRATE_UNIT})"

kz_log "Setting the ${DB_USER} password and granting SELECT, INSERT, UPDATE on ${DB_NAME} (no DELETE, no DDL)"
# ALTER USER applies a DB_PASSWORD rotated in .env (MariaDB keeps the old one
# otherwise). The SQL, password included, goes over stdin.
# GRANT SELECT first so REVOKE has a grant row to act on on every run.
app_pw_sql="$(sql_quote "$DB_PASSWORD")"
db_root_sql <<SQL
CREATE USER IF NOT EXISTS '${DB_USER}'@'%' IDENTIFIED BY '${app_pw_sql}';
ALTER USER '${DB_USER}'@'%' IDENTIFIED BY '${app_pw_sql}';
GRANT SELECT ON \`${DB_NAME}\`.* TO '${DB_USER}'@'%';
REVOKE ALL PRIVILEGES ON \`${DB_NAME}\`.* FROM '${DB_USER}'@'%';
GRANT SELECT, INSERT, UPDATE ON \`${DB_NAME}\`.* TO '${DB_USER}'@'%';
FLUSH PRIVILEGES;
SQL
unset app_pw_sql

kz_log "Seeding the database (SEED_DEMO=${SEED_DEMO})"
# The seed resets the bootstrap super-admin password, so it runs only here,
# not on every pod start.
podman run --rm \
  --pod "$KAIZEN_POD" \
  --label "$KAIZEN_LABEL" \
  --entrypoint bun \
  --env-file "$KAIZEN_JOBS_ENV" \
  -e DB_HOST=127.0.0.1 \
  -e DB_PORT=3306 \
  -e NODE_ENV=production \
  "$KAIZEN_IMAGE_API" \
  run packages/db/src/seed/index.ts

kz_log "Starting API, web and Caddy"
unmask_app_tier
systemctl --user start "$KAIZEN_API_UNIT"
systemctl --user start "$KAIZEN_WEB_UNIT"
systemctl --user start "$KAIZEN_CADDY_UNIT"
if [[ "$WITH_PMA" -eq 1 ]]; then
  kz_log "Starting phpMyAdmin (127.0.0.1 only)"
  systemctl --user start "$KAIZEN_PMA_UNIT"
fi

kz_log "Enabling backup and auth-cleanup timers"
for t in "${KAIZEN_TIMERS[@]}"; do
  systemctl --user enable --now "$t"
done

# Linger lets the user services start at boot without a login. It is a
# user-level setting; uninstall.sh leaves it on because other services may use it.
if [[ "$(loginctl show-user "$USER" -p Linger --value 2>/dev/null)" != "yes" ]]; then
  kz_log "Enabling linger for ${USER}"
  loginctl enable-linger "$USER" || kz_warn "could not enable linger; services start only after login"
fi

echo
kz_log "Kaizen is running:"
kz_print_urls
kz_info "Demo seed: SEED_DEMO=${SEED_DEMO} (only with --with-demo)."
