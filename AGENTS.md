# Kaizen: Agent Instructions

## Environments

Everything runs as rootless Podman containers managed by Quadlet units in `quadlet/`. Use only `podman`, `systemctl --user` and the scripts in `scripts/`. Never use Docker, and never run Bun, npm or other toolchains on the host.

- **Dev**: `localhost/kaizen-dev:latest`, container `kaizen-dev`, in the same `kaizen` pod as the database. It runs the Vite dev server (web, port **14850**) and the Elysia API (port **14851**). The unit is masked by default: `systemctl --user unmask kaizen-dev.service` before starting it.
- **Prod**: `localhost/kaizen-web:latest`, `localhost/kaizen-api:latest` and `localhost/kaizen-caddy:latest` in the `kaizen` pod, with MariaDB 12.3 (`kaizen-db`) and the `kaizen-migrate` oneshot that the API requires. The public entry is Caddy HTTPS on **14857** (`/api` is the API). Web **14853** and API **14854** are bound to `127.0.0.1` only. phpMyAdmin **14855** is localhost-only and starts only with `bash scripts/install.sh --with-pma`. The DB port is never published.

Never rebuild or restart prod images (`kaizen-web`, `kaizen-api`, `kaizen-caddy`) unless the user explicitly says "deploy to prod".

## Scripts

All lifecycle work goes through `scripts/` (each supports `--help`; shared names are in `scripts/common.sh`):

- `install.sh` (`--with-pma`, `--with-demo`, `--no-build`), `build.sh [api|web|caddy|dev]`, `start.sh`, `stop.sh`, `restart.sh`
- `uninstall.sh` (`--purge`, `--remove-quadlets`)
- `backup.sh`, `restore.sh` (`--yes`)
- `test-e2e.sh`, `generate-pdfs.sh`, `rebuild-journal.sh`

See the README for details.

## Dev rebuild

```
bash scripts/build.sh dev
systemctl --user restart kaizen-dev.service
```

## Pre-deploy gate (mandatory before any prod build)

`vite dev` does NOT type-check. `vite build` (used in `container/Containerfile.web`) runs `tsc --noEmit` first and fails on type errors.

Always run this inside `kaizen-dev` before building prod:

```
podman exec kaizen-dev bun run --filter '@kaizen/web' build:check
```

This runs `tsc --noEmit && vite build`, identical to what `container/Containerfile.web` executes. For faster feedback during development:

```
podman exec kaizen-dev bun run --filter '@kaizen/web' type-check
```

## Conventions to keep

- All commands run in containers: `podman exec kaizen-dev bun ...`.
- Archive-only data: the app DB user has `SELECT`/`INSERT`/`UPDATE` only; no hard deletes.
- All mutating API calls need the header `X-Requested-With: kaizen`; PATCH on the main entities needs `expectedUpdatedAt`.
- UI dates go through `apps/web/src/lib/dates.ts` and show as `yyyy-MM-dd HH:mm:ss` local time; the DB and API use UTC.
