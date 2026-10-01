# Kaizen — TPS Guide & Continuous Improvement Platform

[![License: CC BY-SA 4.0](https://img.shields.io/badge/License-CC%20BY--SA%204.0-lightgrey.svg)](https://creativecommons.org/licenses/by-sa/4.0/)
[![Built with Vite](https://img.shields.io/badge/Frontend-Vite%206%20%2B%20React%2019-646CFF?logo=vite)](https://vitejs.dev/)
[![API: Elysia](https://img.shields.io/badge/API-Elysia%20%2B%20Bun-f6c90e?logo=bun)](https://elysiajs.com/)
[![DB: MariaDB](https://img.shields.io/badge/DB-MariaDB%20%2B%20Drizzle-003545?logo=mariadb)](https://mariadb.org/)
[![Deploy: Podman](https://img.shields.io/badge/Deploy-Podman%20%2B%20systemd-892CA0?logo=podman)](https://podman.io/)
[![Status: Active](https://img.shields.io/badge/Status-Active-brightgreen)]()

A full-stack, multi-tenant platform for learning Toyota Production System (TPS)
principles and actively measuring, managing, and sustaining continuous
improvement across any organisation.

---

## Overview

Kaizen combines a comprehensive TPS/Lean guide with a practical management
application. It is built around the principle that improvement must be
**measurable, owned, tracked, and auditable** — not just talked about.

The application avoids the common CI mess of hardcoded statuses, weak
reporting, no lifecycle history, no measurable outcomes, and no structured
root cause analysis. Every item has an owner, every status change is recorded,
and every improvement has a measurable benefit.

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

---

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | Vite 6, React 19, React Router 7, Tailwind CSS, shadcn/ui (dark theme) |
| API | Elysia (Bun), spec-first OpenAPI, Swagger at `/docs` |
| Database | MariaDB + Drizzle ORM, archive-only (no hard deletes) |
| Auth | Email/password, httpOnly session cookie, role-based per tenant |
| Deployment | Rootless Podman + systemd Quadlet, self-hosted |
| PDF Export | Guide PDFs via Playwright; A3 reports via the browser print dialog |
| VSM Editor | React Flow |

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
| 14857 | Caddy HTTPS — the public app. API is under `/api` |

---

## Getting Started

### Prerequisites

- [Podman](https://podman.io/) ≥ 4.x
- [Bun](https://bun.sh/) ≥ 1.x (host, for OpenCode only)
- systemd user services enabled (`loginctl enable-linger $USER`)

### Setup

```bash
# 1. Clone the repo
git clone git@github.com:your-org/kaizen.git
cd kaizen

# 2. Copy env file and fill in values
cp .env.example .env
# Edit .env — set DB credentials, JWT secret, and app URLs

# 3. Install via the setup script (creates Quadlet units, starts containers, runs migrations and seed)
#    Optional: --with-pma  (phpMyAdmin on 127.0.0.1:14855)
#              --with-demo (sample users and records; off by default)
bash scripts/install.sh

# 4. Open the app (default install)
# https://localhost:14857
# /api/docs is admin-only in production.
# The dev container on http://localhost:14850 and http://localhost:14851 is not started by install.
```

Database backups: `bash scripts/backup.sh` writes a dump under `~/kaizen-backups`.
Restore with `bash scripts/restore.sh backups/<file>.sql`. When `NODE_ENV=production`,
install seeds lookups and the bootstrap admin only. Demo users require `bash scripts/install.sh --with-demo`.

### Teardown

`scripts/teardown.sh` is the single canonical teardown script. It removes all
running services, the Podman pod, all containers, locally built images, and the
installed Quadlet unit files. Named volumes (database data) are **retained by
default** and must be explicitly purged.

```bash
# Stop everything and clean up — keeps database volumes intact
bash scripts/teardown.sh

# Full purge — also deletes named volumes (⚠ DATA WILL BE LOST, irreversible)
bash scripts/teardown.sh --purge
```

What each run removes:

| What | Default | `--purge` |
|---|---|---|
| systemd user services (stopped + disabled) | ✅ | ✅ |
| Podman pod (`kaizen`) | ✅ | ✅ |
| Containers (dev, web, api, pma, db) | ✅ | ✅ |
| Locally built images (dev, api, web) | ✅ | ✅ |
| Installed Quadlet unit files | ✅ | ✅ |
| Named volumes (`kaizen-db-data`, `kaizen-uploads`) | ❌ | ✅ |

Source files in `.quadlet/` are never deleted — only the copies installed to
`~/.config/containers/systemd/` are removed. Run `bash scripts/install.sh`
again to reinstall.

---

## Dev Workflow

```bash
# Rebuild dev container after source changes
podman build -f container/Containerfile.dev -t localhost/kaizen-dev:latest . && podman restart kaizen-dev

# Run migrations
podman exec kaizen-dev bun run db:migrate

# Open Swagger UI
http://localhost:14851/docs
```

---

## Project Structure

```
kaizen/
  apps/
    web/              # Vite 6 + React 19 + React Router 7 SPA
      scripts/        # generate-pdfs.ts — Playwright PDF generation script
    api/              # Elysia (Bun) backend
  packages/
    db/               # Drizzle schema, migrations, seed data
    shared/           # Types and constants shared between web + api
  docs/               # Exportable MDX guide content (10 sections + glossary)
  exports/            # Generated PDFs (gitignored — run scripts/generate-pdfs.sh)
  scripts/            # install.sh, teardown.sh, generate-pdfs.sh, and other maintenance scripts
  container/          # Containerfiles (dev, api, web)
  .quadlet/           # Podman Quadlet systemd unit files
```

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

---

## Item Status Lifecycle

```
draft → submitted → under_review → accepted → in_progress → verified → closed
                                              ↘ rejected (→ submitted)
                                              ↘ on_hold  (→ in_progress)
```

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

---

## Guide

The TPS/Kaizen guide is available:

- **In the app** — navigate to `/guide` after login
- **As MDX files** — see [`docs/`](./docs/) in this repository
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

---

## License

This work is licensed under [Creative Commons Attribution-ShareAlike 4.0
International (CC BY-SA 4.0)](./LICENSE.md).

You are free to share and adapt this material for any purpose, including
commercially, provided you give appropriate credit and distribute under the
same license.

---

## Contributing

See [CONTRIBUTING.md](./CONTRIBUTING.md) for architecture, conventions, and contribution workflow.
