# Kaizen — TPS Guide & Continuous Improvement Platform

[![License: CC BY-SA 4.0](https://img.shields.io/badge/License-CC%20BY--SA%204.0-lightgrey.svg)](https://creativecommons.org/licenses/by-sa/4.0/)
[![Built with Next.js](https://img.shields.io/badge/Frontend-Next.js%2015-black?logo=next.js)](https://nextjs.org/)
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
| **A3 Report Builder** | Structured Toyota A3 with PDF export |
| **Value Stream Mapping** | Visual drag-and-drop VSM editor (React Flow) |
| **5S Audit Checklists** | Templates, scheduled audits, photo evidence, trend tracking |
| **Overview Dashboard** | Situational awareness: my items, overdue actions, recent activity |
| **Stats Dashboard** | Pipeline trends, benefit realisation, RCA themes, waste heatmap |
| **TPS/Kaizen Guide** | 10-section extended guide, embedded in app and exported as MDX |

---

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | Next.js 15, Tailwind CSS, shadcn/ui (dark theme) |
| API | Elysia (Bun), spec-first OpenAPI, Swagger at `/docs` |
| Database | MariaDB + Drizzle ORM, archive-only (no hard deletes) |
| Auth | Email/password + JWT, role-based per tenant |
| Deployment | Rootless Podman + systemd Quadlet, self-hosted |
| PDF Export | Playwright (server-side) |
| VSM Editor | React Flow |

---

## Port Assignments

| Port | Service |
|---|---|
| 14850 | Next.js web (dev) |
| 14851 | Elysia API (dev) |
| 14852 | MariaDB |
| 14853 | Next.js web (prod) |
| 14854 | Elysia API (prod) |
| 14855–14859 | Reserved |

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

# 2. Copy env example and fill in values
cp .env.example .env

# 3. Start dev containers
podman-compose -f .quadlet/dev-compose.yml up -d

# 4. Run migrations
podman exec kaizen-api bun run db:migrate

# 5. Seed lookup tables
podman exec kaizen-api bun run db:seed

# 6. Open the app
# Web:  http://localhost:14850
# API:  http://localhost:14851
# Docs: http://localhost:14851/docs
```

---

## Project Structure

```
kaizen/
  apps/
    web/          # Next.js 15 frontend
    api/          # Elysia (Bun) backend
  packages/
    db/           # Drizzle schema, migrations, seed data
    shared/       # Types and constants shared between web + api
  docs/           # Exportable MDX guide content (10 sections)
  .quadlet/       # Podman Quadlet systemd unit files
  Containerfile.dev
  Containerfile.api
  Containerfile.web
```

---

## Roles

| Role | Permissions |
|---|---|
| `admin` | Full tenant access, user management, tenant config |
| `manager` | All items, reports, team management |
| `contributor` | Create and edit own items, view team items |
| `viewer` | Read-only access |

Tenants are provisioned by a **super-admin** only (no self-service signup).

---

## Guide

The TPS/Kaizen guide is available:

- **In the app** — navigate to `/guide` after login
- **As MDX files** — see [`docs/`](./docs/) in this repository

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

## License

This work is licensed under [Creative Commons Attribution-ShareAlike 4.0
International (CC BY-SA 4.0)](./LICENSE.md).

You are free to share and adapt this material for any purpose, including
commercially, provided you give appropriate credit and distribute under the
same license.

---

## Contributing

Contributions welcome. Please open an issue first to discuss what you would
like to change. All contributions are licensed under CC BY-SA 4.0.
