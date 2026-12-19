# Kaizen — TPS Guide & Continuous Improvement Platform

[![License: CC BY-SA 4.0](https://img.shields.io/badge/License-CC%20BY--SA%204.0-lightgrey.svg)](LICENSE.md)
[![Frontend: Vite + React](https://img.shields.io/badge/Frontend-Vite%206%20%2B%20React%2019-646CFF?logo=vite)](https://vitejs.dev/)
[![API: Elysia + Bun](https://img.shields.io/badge/API-Elysia%20%2B%20Bun-f6c90e?logo=bun)](https://elysiajs.com/)
[![DB: MariaDB](https://img.shields.io/badge/DB-MariaDB%2012.3%20%2B%20Drizzle-003545?logo=mariadb)](https://mariadb.org/)
[![Deploy: Podman](https://img.shields.io/badge/Deploy-Podman%20%2B%20Quadlet-892CA0?logo=podman)](https://podman.io/)


A full-stack, multi-tenant platform for learning Toyota Production System (TPS)
principles and actively measuring, managing, and sustaining continuous
improvement across any organisation.

---

## Table of Contents

- [Overview](#overview)
- [Features](#features)
- [Tech Stack](#tech-stack)
- [Port Assignments](#port-assignments)
- [Getting Started](#getting-started)
  - [Prerequisites](#prerequisites)
  - [Setup](#setup)
  - [LAN access and the certificate warning](#lan-access-and-the-certificate-warning)
- [Lifecycle Scripts](#lifecycle-scripts)
  - [Uninstall flags](#uninstall-flags)
  - [Backups and restore](#backups-and-restore)
  - [Pod layout](#pod-layout)
  - [Configuration](#configuration)
- [Dev Workflow](#dev-workflow)
- [Project Structure](#project-structure)
- [Data Model](#data-model)
- [Item Status Lifecycle](#item-status-lifecycle)
- [API Routes](#api-routes)
  - [Request rules](#request-rules)
  - [Web behaviour](#web-behaviour)
- [Roles](#roles)
- [Guide](#guide)
- [Glossary Quick Reference](#glossary-quick-reference)
- [License](#license)
- [Contributing](#contributing)

---

## Overview

Kaizen combines a comprehensive TPS/Lean guide with a practical management
application. It is built around the principle that improvement must be
**measurable, owned, tracked, and auditable** — not just talked about.

The application avoids the common CI mess of hardcoded statuses, weak
reporting, no lifecycle history, no measurable outcomes, and no structured
root cause analysis. Every item has an owner, every status change is recorded,
and every improvement has a measurable benefit.

[↑ Back to TOC](#table-of-contents)

---

## Features

| Module | Description |
|---|---|
| **Kaizen Event Tracker** | Log and manage improvement events with full lifecycle |
| **Improvement Ideas / Problems / Incidents** | Unified item tracking with RCA, actions, and benefits |
| **Waste Identification** | Observe and categorise Muda, Muri, and Mura |
| **KPI Dashboard** | Define metrics, track trends, connect deviations to improvements |
| **A3 Report Builder** | Structured Toyota A3 with browser print / save-as-PDF |
| **Value Stream Mapping** | Visual drag-and-drop VSM editor (React Flow) |
| **5S Audit Checklists** | Templates, scheduled audits, photo evidence, trend tracking |
| **Benefits** | Measurable outcomes on improvement items, with verification |
| **Overview Dashboard** | Situational awareness: my items, overdue actions, recent activity |
| **Stats Dashboard** | Pipeline trends, benefit realisation, RCA themes, waste heatmap |
| **TPS/Kaizen Guide** | 10-section extended guide, embedded in app and exported as print-ready PDF |

[↑ Back to TOC](#table-of-contents)

---

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | Vite 6, React 19, React Router 7, Tailwind CSS, shadcn/ui (dark by default, light toggle) |
| API | Elysia (Bun), spec-first OpenAPI, Swagger at `/docs` |
| Database | MariaDB + Drizzle ORM, archive-only (no hard deletes) |
| Auth | Email/password, httpOnly session cookie, role-based per tenant |
| Deployment | Rootless Podman + systemd Quadlet, self-hosted |
| PDF Export | Guide PDFs via Playwright; A3 reports via the browser print dialog |
| VSM Editor | React Flow |

[↑ Back to TOC](#table-of-contents)

---

## Port Assignments

| Port | Service |
|---|---|
| 14850 | Vite web (dev) |
| 14851 | Elysia API (dev) |
| 3306 | MariaDB inside the pod only — not published on the host |
| 14853 | Vite web (prod), bound to 127.0.0.1 |
| 14854 | Elysia API (prod), bound to 127.0.0.1 |
| 14855 | phpMyAdmin on 127.0.0.1 only, and only when install is run with `--with-pma` |
| 14857 | Caddy HTTPS — the public app, on every host address (`0.0.0.0`). API is under `/api` |

[↑ Back to TOC](#table-of-contents)

---

## Getting Started

### Prerequisites

- Rootless [Podman](https://podman.io/) with Quadlet support (Podman 4.4 or newer)
- systemd user session with linger enabled (`loginctl enable-linger $USER`)

Nothing else is installed on the host. Builds, dependency installs, migrations
and tests all run inside containers. Docker is not used.

### Setup

```bash
# 1. Clone the repo
git clone git@github.com:UncleJS/application_kaizen.git
cd application_kaizen

# 2. Copy env file and fill in values
cp .env.example .env
# Edit .env: set DB credentials, JWT secret, bootstrap admin and app URLs

# 3. Install (builds images, writes Quadlet units, starts the pod, runs migrations and seed)
#    Optional: --with-pma  (phpMyAdmin on 127.0.0.1:14855)
#              --with-demo (sample users and records; off by default)
bash scripts/install.sh

# 4. Open the app (default install)
# https://localhost:14857
# /api/docs is admin-only in production.
# The dev container (http://localhost:14850 and http://localhost:14851) is not started by install.
```

In production (`NODE_ENV=production`) install seeds lookups and the bootstrap
admin only. Demo users require `bash scripts/install.sh --with-demo`. The seed
never overwrites an existing tenant or super-admin password.

[↑ Back to TOC](#table-of-contents)

### LAN access and the certificate warning

The app answers at every address of the host on port 14857:
`https://localhost:14857`, `https://127.0.0.1:14857`, `https://<host-ip>:14857`
and `https://<hostname>:14857`. Nothing has to be configured per address:

- Caddy serves a catch-all `:14857` site and its internal CA issues a
  certificate on demand for whatever name or IP the browser asks for.
- The web bundle calls the API at the same-origin path `/api`, so a browser on
  another machine talks to this host, not to its own localhost.
- The session cookie has no `Domain` and requests are same-origin, so no CORS
  entry is needed for each address.

The other ports (web 14853, API 14854, phpMyAdmin 14855, dev 14850/14851) stay
on `127.0.0.1`. If a host firewall blocks 14857, open it there (on Fedora:
`sudo firewall-cmd --permanent --add-port=14857/tcp && sudo firewall-cmd --reload`;
the default `FedoraWorkstation` zone already allows ports 1025-65535).

The certificates come from Caddy's own CA, which other machines do not trust,
so browsers show a certificate warning. Either accept it once per browser, or
trust the Kaizen root CA. The CA is kept in the `kaizen-caddy-data` volume, so
it stays the same across restarts (it is deleted by `uninstall.sh --purge`).
Export the root certificate with Podman:

```bash
podman exec kaizen-caddy cat /data/caddy/pki/authorities/local/root.crt > kaizen-root.crt
```

Then import `kaizen-root.crt` as a trusted authority on each client (browser
certificate settings, or the OS trust store). A `.crt` holds no private key and
is safe to copy around.

Names (`localhost`, the hostname) get a certificate for that name. A browser
that connects by IP sends no name, so Caddy issues the certificate for the
host's LAN IP; on this host, `https://127.0.0.1:14857` therefore still shows a
name mismatch even with the CA trusted. Use `https://localhost:14857` locally.
On-demand issuance has no allowlist (Caddy logs a warning about it): any name a
client sends gets a certificate from the local CA, stored in `kaizen-caddy-data`.

[↑ Back to TOC](#table-of-contents)

---

## Lifecycle Scripts

Everything under `scripts/` only calls `podman` and `systemctl --user`; the real
work happens in containers. All scripts accept `-h` / `--help`, work from any
directory, and are safe to re-run. Shared names (pod, units, images, volumes,
ports) live in `scripts/common.sh`, which the other scripts source.

| Script | Purpose | Flags / arguments |
|---|---|---|
| `scripts/install.sh` | Check prerequisites, build images, derive `~/.config/kaizen/{db,api,jobs,dev,caddy}.env` from the repo `.env` (mode 0600), generate the proxy secret once, copy `quadlet/` units to `~/.config/containers/systemd/` (timers to `~/.config/systemd/user`), `daemon-reload`, unmask the units a default uninstall masked, then start in order: DB (root password checked), migrate, app-user password and grants, seed, API, web, Caddy | `--with-pma`, `--with-demo`, `--no-build` |
| `scripts/build.sh` | Build or rebuild the images (`kaizen-api`, `kaizen-web`, `kaizen-caddy`, `kaizen-dev`). Running services keep the old image until restarted | optional image names: `api` `web` `caddy` `dev` (default: all) |
| `scripts/start.sh` | Start the pod, services and timers, then print the URL | none |
| `scripts/stop.sh` | Stop timers, services and the pod. Data is kept | none |
| `scripts/restart.sh` | `stop.sh`, then `start.sh`. Use after `build.sh`; the migrate job runs again before the API starts | none |
| `scripts/uninstall.sh` | Remove everything Kaizen created to build and run its pod (services, failed units, pod, containers, built and pulled images, `~/.config/kaizen`). Kept units are masked so they do not start at the next login or boot. Ends with a leftover check and exits 1 if anything remains. Replaces the old `teardown.sh` | `--purge`, `--remove-quadlets` |
| `scripts/backup.sh` | Dump the database and export the uploads volume. The API keeps running (consistent InnoDB snapshot). Files are written as `*.partial` and renamed when complete. Run daily by `kaizen-backup.timer` | optional `[output-dir]` (default `$KAIZEN_BACKUP_DIR` or `~/kaizen-backups`); `BACKUP_KEEP_DAYS` (default 14, `0` keeps all) |
| `scripts/restore.sh` | Restore a `backup.sh` dump and its sibling uploads archive: confirm, write a safety dump to `pre-restore/`, stop the API, load the dump, empty the uploads volume and import the archive (photos uploaded after the backup are removed), re-run migrate, start the API | `--yes`, `<kaizen-YYYYmmddTHHMMSSZ.sql>` |
| `scripts/test-e2e.sh` | Run the Playwright suite against a production Vite build inside `kaizen-dev` | `--no-build`, then any Playwright args |
| `scripts/generate-pdfs.sh` | Generate the guide PDFs inside `kaizen-dev` and copy them to `exports/` (needs a running `kaizen-dev`) | none |
| `scripts/rebuild-journal.sh` | Keep `packages/db/drizzle/meta/_journal.json` in sync with the `*.sql` migrations | none |
| `scripts/api-entrypoint.sh` | Entrypoint of the API image (runs as the non-root `bun` user). Not run by hand | none |

### Uninstall flags

By default `uninstall.sh` keeps the named volumes (`kaizen-db-data`,
`kaizen-uploads`, `kaizen-caddy-data`) and the Quadlet units, and says what it kept. The kept units
still say `WantedBy=default.target`, so it masks them
(`systemctl --user mask kaizen-pod.service kaizen-db.service ...`); nothing
Kaizen starts at the next login or boot. `install.sh` unmasks them again.
`--remove-quadlets` removes the masks together with the unit files.

```bash
# Remove services, pod, containers, images and ~/.config/kaizen. Keeps volumes and units
bash scripts/uninstall.sh

# Also delete the volumes and ~/kaizen-backups (DATA WILL BE LOST, irreversible)
bash scripts/uninstall.sh --purge

# Also remove the installed units from ~/.config/containers/systemd and ~/.config/systemd/user
bash scripts/uninstall.sh --remove-quadlets

# Leave the host as if Kaizen had never been installed
bash scripts/uninstall.sh --purge --remove-quadlets
```

### Backups and restore

```bash
bash scripts/backup.sh                       # writes kaizen-<stamp>.sql and kaizen-uploads-<stamp>.tar
bash scripts/restore.sh ~/kaizen-backups/kaizen-<stamp>.sql
bash scripts/restore.sh --yes ~/kaizen-backups/kaizen-<stamp>.sql   # no prompt
```

### Pod layout

```mermaid
flowchart LR
    user([Browser]) -->|HTTPS 14857| caddy[kaizen-caddy]
    subgraph pod [kaizen pod]
        caddy --> web[kaizen-web]
        caddy -->|/api| api[kaizen-api]
        migrate[kaizen-migrate oneshot] --> db[(kaizen-db MariaDB 12.3)]
        api --> db
        dev[kaizen-dev, masked by default] --> db
    end
    migrate -. required by .-> api
    db --- dbvol[(kaizen-db-data)]
    api --- upvol[(kaizen-uploads)]
    caddy --- cavol[(kaizen-caddy-data)]
```

- Quadlet units live in `quadlet/` and are copied to `~/.config/containers/systemd/` by `install.sh`.
- Caddy runs from an image built from `container/Containerfile.caddy` (no bind mount). `.containerignore` keeps build contexts small.
- `kaizen-migrate` is a oneshot unit that the API `Requires`.
- MariaDB 12.3 (current LTS) runs with `MARIADB_AUTO_UPGRADE=1`. The DB session time zone is `+00:00`.
- The app DB user has `SELECT`/`INSERT`/`UPDATE` only (archive-only, no hard deletes). Migrations and seed use the root user via `MIGRATE_DATABASE_URL`.
- All images run as a non-root user.

### Configuration

Set in the repo `.env` (see `.env.example`):

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | App DB user, used by the API |
| `MIGRATE_DATABASE_URL` | Root DB user, used only by the migrate and seed jobs |
| `UPLOAD_TENANT_QUOTA_MB` | Per-tenant upload quota (default 500) |
| `DB_POOL_MAX` | API DB connection pool size |

`X-Forwarded-For` is trusted only on requests that carry the shared proxy
secret header `X-Kaizen-Proxy`. Being on loopback is not enough: every pod
member and the published `127.0.0.1:14854` port reach the API from loopback.
`install.sh` generates the secret once (`~/.config/kaizen/proxy.secret`, mode
0600, reused on re-runs) and writes it as `KAIZEN_PROXY_SECRET` to `api.env`,
`caddy.env` and `dev.env`. Caddy strips any client-sent `X-Kaizen-Proxy` and
adds its own with `header_up`. There is nothing to set in `.env`.

Login rate limits: at most 8 attempts per client IP and email in 15 minutes.
After 5 failed attempts on one email in one tenant, IPs that have already failed
for that email must wait an exponential backoff (up to 15 minutes) between
attempts. An IP with no recent failures is not held back by that backoff, so a
correct password still works while someone else is guessing.

Passwords: MariaDB keeps the passwords it was initialised with. When you change
`DB_PASSWORD` in `.env`, re-run `install.sh`; it runs `ALTER USER` for the app
user (SQL over stdin). `DB_ROOT_PASSWORD` is not rotated automatically: if root
cannot log in with the value in `.env`, `install.sh` stops and explains how to
put the old value back or change it in MariaDB first.

[↑ Back to TOC](#table-of-contents)

---

## Dev Workflow

The dev container (`kaizen-dev`) lives in the same pod as the database and is
masked by default. All commands run inside it; never run Bun or npm on the host.

```bash
# Rebuild the dev image after source changes, then restart
bash scripts/build.sh dev
systemctl --user unmask kaizen-dev.service
systemctl --user restart kaizen-dev.service

# Run migrations / seed
podman exec kaizen-dev bun run db:migrate
podman exec kaizen-dev bun run db:seed

# Checks
podman exec kaizen-dev bun run --filter '@kaizen/web' type-check
podman exec kaizen-dev bun run --filter '@kaizen/web' lint
podman exec kaizen-dev bun run --filter '@kaizen/web' test:unit   # runs under America/New_York and Asia/Kolkata
podman exec kaizen-dev bun test                                    # API tests

# End-to-end tests (Playwright, en-US locale, America/New_York)
bash scripts/test-e2e.sh

# Swagger UI: http://localhost:14851/docs
```

Lint uses typescript-eslint. Playwright fails on `M/d/yyyy` or AM/PM text, so
every date in the UI must go through `apps/web/src/lib/dates.ts`.

[↑ Back to TOC](#table-of-contents)

---

## Project Structure

```
application_kaizen/
  apps/
    web/              # Vite 6 + React 19 + React Router 7 SPA
      scripts/        # generate-pdfs.ts, Playwright PDF generation script
    api/              # Elysia (Bun) backend
  packages/
    db/               # Drizzle schema, migrations, seed data
    shared/           # Types and constants shared between web + api
  docs/               # Exportable MDX guide content (10 sections + glossary), plus historical rebuild docs
  exports/            # Generated PDFs (gitignored, run scripts/generate-pdfs.sh)
  scripts/            # Lifecycle and maintenance scripts (see Lifecycle Scripts)
  container/          # Containerfiles (dev, api, web, caddy)
  quadlet/            # Podman Quadlet unit files and systemd timers
```

[↑ Back to TOC](#table-of-contents)

---

## Data Model

All rows are scoped to a `tenant_id` — there is no cross-tenant data leakage by
design. The lifecycle is archive-only: records are never hard-deleted; they are
flagged `archived_at` instead. All mutations are recorded to an immutable
`audit_log` table that cannot be updated or deleted.

| Table | Purpose |
|---|---|
| `tenants` | Tenant registry |
| `users` | Users (cross-tenant; linked to tenants via `tenant_users`) |
| `tenant_users` | User↔tenant membership with role |
| `teams` / `process_areas` | Org structure within a tenant |
| `items` | Core improvement item (idea/problem/incident) |
| `actions` | Tasks linked to items |
| `rca` / `rca_whys` / `rca_contributors` | Root cause analysis |
| `benefits` | Expected and actual benefits per item |
| `waste_observations` | Muda/Muri/Mura observations |
| `kaizen_events` / `kaizen_event_items` | Events with linked items |
| `a3_reports` | A3 structured problem-solving records |
| `kpis` / `kpi_entries` | KPI definitions and historical values |
| `audit_templates` / `audit_template_items` | 5S audit template definitions |
| `audit_runs` / `audit_run_items` | Completed 5S audits |
| `vsm_maps` / `vsm_nodes` / `vsm_edges` | Value stream maps |
| `audit_log` | Immutable change history for all records |
| `lkp_*` (15 tables) | Lookup tables for types, statuses, categories |

[↑ Back to TOC](#table-of-contents)

---

## Item Status Lifecycle

```mermaid
stateDiagram-v2
    draft --> submitted
    submitted --> under_review
    under_review --> accepted
    accepted --> in_progress
    in_progress --> verified
    verified --> closed
    accepted --> rejected
    rejected --> submitted
    accepted --> on_hold
    on_hold --> in_progress
```

[↑ Back to TOC](#table-of-contents)

---

## API Routes

Full OpenAPI spec at `/docs` (Swagger UI) when running.

| Group | Endpoints |
|---|---|
| Auth | `/auth/login`, `/auth/logout`, `/auth/me` |
| Items | `/items`, `/items/:id`, `/items/:id/actions`, `/items/:id/rca`, `/items/:id/benefits` |
| Waste | `/waste` |
| Kaizen Events | `/kaizen` |
| A3 Reports | `/a3` |
| KPIs | `/kpi` |
| Audit | `/audit-checklists` |
| VSM | `/vsm` |
| Dashboard | `/dashboard`, `/dashboard/stats` |
| Lookups | `/lookups/*` |
| Admin | `/tenants`, `/users`, `/areas-teams` |

### Request rules

- Every `POST`, `PUT`, `PATCH` and `DELETE` must send the header `X-Requested-With: kaizen`, otherwise the API answers `403` (CSRF).
- `PATCH` on items, actions, RCA, benefits, kaizen events, A3, KPIs, VSM, waste and audit runs, and `PUT /vsm/:id/canvas`, require `expectedUpdatedAt`. A stale value returns `409 STALE_WRITE`, an archived record `409 ARCHIVED`, an empty body `400`.
- Approval and verification: `POST /a3/:id/approve`, `POST /a3/:id/unapprove`, `POST /benefits/:id/verify`, `POST /benefits/:id/unverify` (MANAGER and above).
- Moving an A3 or an RCA into `approved` or `closed` through `PATCH` needs MANAGER or above (`403` otherwise). Other status moves stay open to contributors.
- `/vsm`, `/users` and `/tenants/public` are paginated.
- History responses hide `ip` and `userAgent` below ADMIN.
- Uploads need CONTRIBUTOR or above and count against a per-tenant quota (`413` when exceeded).
- Login has a per-email back-off after repeated failures.
- Migrations `0013` to `0015` add the VSM canvas archive, the unique audit run items and the unique RCA lookup per tenant.

### Web behaviour

- Dark theme by default with a light theme toggle (sidebar, guide header and login page).
- An expired session shows a re-login dialog that keeps the current page; the login page honours `?next=`.
- All dates go through `apps/web/src/lib/dates.ts` and are shown as `yyyy-MM-dd HH:mm:ss` in local time (the API and database use UTC).

[↑ Back to TOC](#table-of-contents)

---

## Roles

| Role | Rank | Permissions |
|---|---|---|
| `super_admin` | 50 | Cross-tenant access, tenant provisioning, platform administration |
| `admin` | 40 | Full tenant access, user management, tenant config |
| `manager` | 30 | All items, reports, team management |
| `contributor` | 20 | Create and edit own items, view team items |
| `viewer` | 10 | Read-only access |

Tenants are provisioned by a **super_admin** only (no self-service signup).

[↑ Back to TOC](#table-of-contents)

---

## Guide

The TPS/Kaizen guide is available:

- **In the app** — navigate to `/guide` after login
- **As MDX files**: see [`docs/`](./docs/) in this repository
- **As PDFs** — run `bash scripts/generate-pdfs.sh` to generate 11 print-ready PDFs in `exports/`

Sections:
1. Introduction to the Toyota Production System
2. The Two Pillars: Just-In-Time & Jidoka
3. Kaizen: The Philosophy of Continuous Improvement
4. The Three Ms: Muda, Muri, Mura
5. Value Stream Mapping
6. 5S: Workplace Organisation
7. A3 Problem Solving
8. Standard Work and Visual Management
9. KPIs and Measurement for Lean
10. Putting It Together: Running a Kaizen Event

[↑ Back to TOC](#table-of-contents)

---

## Glossary Quick Reference

| Term | Meaning |
|---|---|
| Kaizen (改善) | Change for the better; continuous improvement philosophy |
| Gemba (現場) | The actual place where work happens |
| Muda (無駄) | Waste — non-value-adding activity |
| Muri (無理) | Overburden — demanding more than sustainable capacity |
| Mura (斑) | Unevenness — demand variation creating peaks and troughs |
| Kanban (看板) | Signal card authorising production or replenishment |
| Jidoka (自働化) | Autonomation — stop at source of defect |
| Takt time | Available time ÷ customer demand; production heartbeat |
| PDCA | Plan-Do-Check-Act; the scientific improvement cycle |
| A3 | Single-page structured problem-solving format |
| VSM | Value Stream Mapping — end-to-end flow visualisation |
| 5S | Sort, Set, Shine, Standardise, Sustain — workplace organisation |
| Poka-yoke (ポカヨケ) | Mistake-proofing — make errors impossible or immediately visible |
| Heijunka (平準化) | Production smoothing / load levelling |
| Hoshin Kanri (方針管理) | Policy deployment — strategy cascade to team level |

> See [docs/glossary.mdx](./docs/glossary.mdx) for the full ~60-term glossary.

[↑ Back to TOC](#table-of-contents)

---

## License

This work is licensed under [Creative Commons Attribution-ShareAlike 4.0
International (CC BY-SA 4.0)](./LICENSE.md).

You are free to share and adapt this material for any purpose, including
commercially, provided you give appropriate credit and distribute under the
same license.

[↑ Back to TOC](#table-of-contents)

---

## Contributing

See [CONTRIBUTING.md](./CONTRIBUTING.md) for architecture, conventions, and contribution workflow.

[↑ Back to TOC](#table-of-contents)

---

© 2026 UncleJS — Licensed under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)
