# Kaizen — Product Requirements Document (PRD)

[![License: CC BY-SA 4.0](https://img.shields.io/badge/License-CC%20BY--SA%204.0-lightgrey.svg)](../../LICENSE.md) [![Status: Historical](https://img.shields.io/badge/Status-Historical-lightgrey)](../../README.md) [![API: Elysia + Bun](https://img.shields.io/badge/API-Elysia%20%2B%20Bun-f6c90e?logo=bun)](https://elysiajs.com/) [![DB: MariaDB](https://img.shields.io/badge/DB-MariaDB%20%2B%20Drizzle-003545?logo=mariadb)](https://mariadb.org/)

> **Historical document.** This is a planning/reference snapshot and may describe superseded architecture (for example Next.js, or earlier session and auth details). The current system is described in the [README](../../README.md) and the code.


> **Version:** 1.0  
> **Date:** April 2026  
> **Status:** Approved for rebuild  
> **Source:** Reverse-engineered from production codebase  
> **Companion docs:**
> - `REBUILD_PRODUCT_SPEC.md` — full business rules and technical spec
> - `REBUILD_PHASED_PLAN.md` — delivery phases and milestones
> - `REBUILD_BACKLOG.md` — epics, stories, acceptance criteria

---

## Table of Contents

- [1. Product Vision](#1-product-vision)
  - [Value Proposition](#value-proposition)
- [2. Goals](#2-goals)
  - [Rebuild Goals](#rebuild-goals)
  - [Non-Goals for Initial Rebuild](#non-goals-for-initial-rebuild)
- [3. Users and Personas](#3-users-and-personas)
  - [Roles](#roles)
  - [User Stories by Persona](#user-stories-by-persona)
- [4. Scope](#4-scope)
  - [In Scope — Modules](#in-scope--modules)
- [5. Functional Requirements](#5-functional-requirements)
  - [FR-01 — Authentication](#fr-01--authentication)
  - [FR-02 — Authorisation](#fr-02--authorisation)
  - [FR-03 — Items](#fr-03--items)
  - [FR-04 — Actions](#fr-04--actions)
  - [FR-05 — RCA](#fr-05--rca)
  - [FR-06 — Benefits](#fr-06--benefits)
  - [FR-07 — Waste](#fr-07--waste)
  - [FR-08 — Kaizen Events](#fr-08--kaizen-events)
  - [FR-09 — A3 Reports](#fr-09--a3-reports)
  - [FR-10 — KPIs](#fr-10--kpis)
  - [FR-11 — 5S Audits](#fr-11--5s-audits)
  - [FR-12 — VSM](#fr-12--vsm)
  - [FR-13 — Dashboards](#fr-13--dashboards)
  - [FR-14 — Guide & Glossary](#fr-14--guide--glossary)
  - [FR-15 — Audit Log](#fr-15--audit-log)
- [6. Non-Functional Requirements](#6-non-functional-requirements)
- [7. UX Requirements](#7-ux-requirements)
  - [UX-01 — Visual Language Preservation](#ux-01--visual-language-preservation)
  - [UX-02 — Navigation Model Preservation](#ux-02--navigation-model-preservation)
  - [UX-03 — Page Pattern Consistency](#ux-03--page-pattern-consistency)
  - [UX-04 — Status and Role Badges](#ux-04--status-and-role-badges)
- [8. Constraints and Decisions](#8-constraints-and-decisions)
  - [Open Decisions for Rebuild](#open-decisions-for-rebuild)
  - [Fixed Constraints](#fixed-constraints)
- [9. Acceptance Criteria](#9-acceptance-criteria)
  - [AC-01 — Module Completeness](#ac-01--module-completeness)
  - [AC-02 — Status Transitions](#ac-02--status-transitions)
  - [AC-03 — Tenant Isolation](#ac-03--tenant-isolation)
  - [AC-04 — Archive Integrity](#ac-04--archive-integrity)
  - [AC-05 — Audit Completeness](#ac-05--audit-completeness)
  - [AC-06 — Role Enforcement](#ac-06--role-enforcement)
  - [AC-07 — Visual Parity](#ac-07--visual-parity)
  - [AC-08 — Dashboards](#ac-08--dashboards)
  - [AC-09 — API Documentation](#ac-09--api-documentation)
  - [AC-10 — Guide Presence](#ac-10--guide-presence)
- [10. Out of Scope](#10-out-of-scope)

---

## 1. Product Vision

Kaizen is a **multi-tenant continuous improvement platform** that equips teams practicing
Lean/TPS methodologies with the tools to capture, investigate, track, and measure workplace
improvements. It combines an operational system with an embedded learning guide, keeping the
theory and practice in one place.

### Value Proposition

> Give every team member — from the shop floor contributor to the senior manager — a single
> tool to raise improvement ideas, analyse root causes, track corrective actions, run 5S audits,
> and prove measurable benefit, all without losing a single record.

[↑ Back to TOC](#table-of-contents)

---

## 2. Goals

### Rebuild Goals

| # | Goal |
|---|---|
| G1 | Restore functional parity with the current application across all modules |
| G2 | Preserve the current dark, sidebar-driven visual language |
| G3 | Maintain archive-only data integrity and full audit traceability |
| G4 | Maintain multi-tenant isolation at every data boundary |
| G5 | Deliver a testable, documented API contract |
| G6 | Support all existing role-based permission boundaries |

### Non-Goals for Initial Rebuild

- No new features beyond current scope.
- No UX redesign beyond minor polish.
- No public API / webhook integrations.
- No file attachment hosting (photo URLs remain external).

[↑ Back to TOC](#table-of-contents)

---

## 3. Users and Personas

### Roles

| Role | Description | Primary Tasks |
|---|---|---|
| **Super Admin** | Platform operator | Provision tenants, manage platform users |
| **Admin** | Tenant admin | Manage workspace: users, areas, teams, lookups |
| **Manager** | Team or area leader | Review items, archive old records, review dashboards, track KPIs |
| **Contributor** | Practitioner | Create items, raise RCA, log actions, fill 5S audits, enter KPI data |
| **Viewer** | Observer / auditor | Read-only access to all content in their tenant |

### User Stories by Persona

**Contributor:**
- As a contributor, I want to log an improvement idea so it gets tracked and assigned.
- As a contributor, I want to raise a root cause analysis linked to a problem item.
- As a contributor, I want to fill in a 5S audit checklist and submit my scores.

**Manager:**
- As a manager, I want to see all overdue actions so I can escalate them.
- As a manager, I want to transition an item through the review workflow.
- As a manager, I want to see a pipeline trend chart to assess improvement velocity.

**Admin:**
- As an admin, I want to add a new team member to my workspace.
- As an admin, I want to create process areas that match my organisational structure.

**Super Admin:**
- As a super admin, I want to provision a new tenant workspace.
- As a super admin, I want to manage which users belong to which tenants.

[↑ Back to TOC](#table-of-contents)

---

## 4. Scope

### In Scope — Modules

| Module | Description |
|---|---|
| Authentication | Login, logout, session, rate limiting |
| Tenant Admin | Provisioning, slug management |
| User Admin | Membership, roles, profile |
| Areas & Teams | Hierarchical process areas; teams with leaders |
| Lookups | Configurable reference data: types, categories, statuses, etc. |
| Items | Core improvement tracker with full lifecycle |
| Actions | Tasks linked to items or RCA |
| RCA | Root cause analysis with 5-Whys and fishbone |
| Benefits | Measurable outcomes of improvements |
| Waste | Muda/Muri/Mura observations |
| Kaizen Events | Formal time-boxed improvement events |
| A3 Reports | Toyota A3 structured problem-solving |
| KPIs | Metric definitions and time-series entries |
| 5S Audits | Templates, runs, scoring, trend |
| VSM | Value stream maps with node/edge canvas |
| Dashboards | Overview and analytics/stats |
| Guide | Embedded TPS guide and glossary |
| Audit Log | Immutable change history per entity |

[↑ Back to TOC](#table-of-contents)

---

## 5. Functional Requirements

### FR-01 — Authentication

| ID | Requirement |
|---|---|
| FR-01.1 | Users log in with workspace slug, email, and password |
| FR-01.2 | Workspace is resolved from slug before login credentials are checked |
| FR-01.3 | Incorrect credentials always return a generic failure (no enumeration) |
| FR-01.4 | Login is rate-limited to 8 failed attempts per 15 minutes per IP+email+tenant |
| FR-01.5 | Sessions are JWT-based with an 8-hour default expiry |
| FR-01.6 | Logout revokes the token immediately via a server-side denylist |
| FR-01.7 | All protected endpoints validate the token is not revoked |
| FR-01.8 | Tenant membership must be active for login to succeed |

### FR-02 — Authorisation

| ID | Requirement |
|---|---|
| FR-02.1 | Five roles: super_admin, admin, manager, contributor, viewer |
| FR-02.2 | Roles are ranked; higher roles inherit lower-role permissions |
| FR-02.3 | Minimum role is enforced per endpoint (see product spec) |
| FR-02.4 | super_admin bypasses tenant isolation |
| FR-02.5 | All other users are strictly scoped to their tenant |

### FR-03 — Items

| ID | Requirement |
|---|---|
| FR-03.1 | Items have a system-generated reference number `KZ-YYYY-NNNN` |
| FR-03.2 | Required at creation: title, item type, status, assignee |
| FR-03.3 | Status transitions are validated against an allowed transition map |
| FR-03.4 | `fromStatusCode` must match current stored status to prevent stale transitions |
| FR-03.5 | Risk score is computed automatically from impact × likelihood |
| FR-03.6 | Transitioning to `verified`, `closed`, or `rejected` sets appropriate timestamps |
| FR-03.7 | Item history returns the full audit log for the item |
| FR-03.8 | Archiving items requires manager role; no hard delete |

### FR-04 — Actions

| ID | Requirement |
|---|---|
| FR-04.1 | Actions may link to an item and/or an RCA record |
| FR-04.2 | Overdue filter returns actions where dueDate < today and not closed/cancelled |
| FR-04.3 | Completing an action sets `completedAt` |
| FR-04.4 | Status transitions follow the allowed action transition map |

### FR-05 — RCA

| ID | Requirement |
|---|---|
| FR-05.1 | RCA must link to an item |
| FR-05.2 | 5-Whys chain is replaced atomically (full replace per save) |
| FR-05.3 | Fishbone contributors are replaced atomically |
| FR-05.4 | RCA status follows its own transition map (draft → in_review → approved → closed) |

### FR-06 — Benefits

| ID | Requirement |
|---|---|
| FR-06.1 | Benefits link to an item |
| FR-06.2 | Fields: benefit type, unit, baseline, target, actual, measurement date |
| FR-06.3 | Benefits can be verified (verifiedBy, verifiedAt) |

### FR-07 — Waste

| ID | Requirement |
|---|---|
| FR-07.1 | Waste type lookup covers 8 DOWNTIME (Muda), Muri, Mura |
| FR-07.2 | Waste observations link optionally to an item |
| FR-07.3 | Area scoping is optional but validated against tenant |

### FR-08 — Kaizen Events

| ID | Requirement |
|---|---|
| FR-08.1 | Events have a date range (start/end) and an owner |
| FR-08.2 | Multiple items can be linked to a single event |
| FR-08.3 | Item links are validated to belong to the same tenant |
| FR-08.4 | Status follows: planned → in_progress → complete / cancelled |

### FR-09 — A3 Reports

| ID | Requirement |
|---|---|
| FR-09.1 | A3 reports have eight structured text sections |
| FR-09.2 | Sections are optional and can be saved incrementally |
| FR-09.3 | A3 can link to an item and/or a kaizen event |
| FR-09.4 | Approval flow: draft → in_review → approved → closed |
| FR-09.5 | `approvedBy` and `approvedAt` are set when approved |

### FR-10 — KPIs

| ID | Requirement |
|---|---|
| FR-10.1 | KPI definition includes direction: `higher_better` or `lower_better` |
| FR-10.2 | KPI entries carry the recorded value, optional note, and recorded date |
| FR-10.3 | KPIs can be scoped to an area or team |

### FR-11 — 5S Audits

| ID | Requirement |
|---|---|
| FR-11.1 | Templates define a checklist; items belong to one of five 5S pillars |
| FR-11.2 | Run creation pre-populates audit run items from active template items |
| FR-11.3 | Backfill endpoint is idempotent; only operates on empty runs |
| FR-11.4 | Scoring accepts per-item score, note, and photo URL |
| FR-11.5 | `totalScore` is recomputed from item scores on every score submission |
| FR-11.6 | `markComplete: true` on scoring sets `conductedAt` timestamp |
| FR-11.7 | Template item removal uses `isActive = false`, never hard delete |

### FR-12 — VSM

| ID | Requirement |
|---|---|
| FR-12.1 | Maps are typed as current-state or future-state |
| FR-12.2 | Nodes carry position coordinates, timing data, and optional JSON metadata |
| FR-12.3 | Edge types drive rendering style (push/pull/info/manual) |
| FR-12.4 | Nodes and edges are tenant-scoped via their parent map |

### FR-13 — Dashboards

| ID | Requirement |
|---|---|
| FR-13.1 | Overview dashboard surfaces: my items, overdue actions, recent activity, items by status, workload, upcoming due dates, latest events |
| FR-13.2 | Stats dashboard supports 30/90/180/365-day range |
| FR-13.3 | Stats charts: pipeline trend, benefit realisation, RCA themes, waste heatmap, actions health, 5S score trend, ownership health |

### FR-14 — Guide & Glossary

| ID | Requirement |
|---|---|
| FR-14.1 | TPS guide is embedded in the app, not a link to external docs |
| FR-14.2 | Guide covers: TPS Intro, JIT/Jidoka, Kaizen Philosophy, 3M, VSM, 5S, A3, Standard Work, KPIs, Running Kaizen Events |
| FR-14.3 | Glossary provides definitions for TPS terminology |

### FR-15 — Audit Log

| ID | Requirement |
|---|---|
| FR-15.1 | All INSERT, UPDATE, STATUS_CHANGE, DELETE (archive), RESTORE operations write an audit entry |
| FR-15.2 | Audit entries include diff (old/new values per changed field) |
| FR-15.3 | Audit log is append-only; no UPDATE or DELETE is ever issued against it |
| FR-15.4 | History endpoint per item returns the tenant-scoped audit trail |

[↑ Back to TOC](#table-of-contents)

---

## 6. Non-Functional Requirements

| ID | Requirement | Target |
|---|---|---|
| NFR-01 | All domain reads/writes are tenant-scoped | Zero cross-tenant data leakage |
| NFR-02 | No hard deletes on domain records | archivedAt/archivedBy pattern everywhere |
| NFR-03 | Immutable audit trail | No UPDATE/DELETE on audit_log |
| NFR-04 | Role enforcement | 403 on every under-privileged attempt |
| NFR-05 | API documentation | Swagger UI at /docs, OpenAPI JSON at /openapi.json |
| NFR-06 | Search input sanitisation | Wildcard characters escaped; 50-char limit |
| NFR-07 | JWT secret validation at startup | Non-default, min 32 chars; throws on startup if invalid |
| NFR-08 | Password hashing | bcrypt cost 12 via Bun.password |
| NFR-09 | Responsive UI | Usable on tablet and above; tables scroll horizontally on small screens |
| NFR-10 | Accessible focus | Keyboard-navigable forms and interactive elements |
| NFR-11 | Consistent dark theme | No light mode; HTML class="dark" forced |
| NFR-12 | API response envelope | Consistent `{success, data}` / `{success, error}` shape |

[↑ Back to TOC](#table-of-contents)

---

## 7. UX Requirements

### UX-01 — Visual Language Preservation

The rebuild must preserve the existing dark, high-contrast visual style:

- Always-dark theme (near-black background, cyan/blue primary accent).
- Japanese branding: 改善 / 改 in the sidebar header.
- shadcn/ui component patterns with Radix UI primitives.
- Recharts for all analytics with dark tooltip styling.

### UX-02 — Navigation Model Preservation

- Left sidebar with collapse/expand toggle.
- Grouped navigation (Overview, Work Items, Analysis, Events & Audits, Performance).
- Sidebar and nav group collapse states persisted in localStorage.
- Active link: left border + primary background tint.

### UX-03 — Page Pattern Consistency

- List pages: PageHeader + search bar + sortable table + empty state.
- Detail pages: PageHeader + breadcrumb + stacked cards + history.
- Create/edit pages: max-width card form + responsive grid.
- Loading: `"Loading…"` text. Error: `text-destructive` text.

### UX-04 — Status and Role Badges

- Status badges are colour-coded from the lookup's `color` field.
- Role badges use defined background/text colour pairs per role code.
- Overdue dates shown in `text-destructive`.

[↑ Back to TOC](#table-of-contents)

---

## 8. Constraints and Decisions

### Open Decisions for Rebuild

The following architectural decisions must be confirmed before implementation begins.
See `REBUILD_PHASED_PLAN.md` Phase 0 for decision gates.

| Decision | Options |
|---|---|
| DB schema | Reuse existing schema vs redesign |
| API compatibility | Exact parity vs clean-slate contract |
| UI fidelity | Exact clone vs "visually similar" rebuild |
| Cutover | Big-bang vs staged migration |
| Auth provider | Keep custom JWT vs adopt external provider |

### Fixed Constraints

- Stack: Next.js/React (frontend), Bun + Elysia (backend), MariaDB + Drizzle (DB).
- Deployment: rootless Podman + systemd (Quadlet), no Docker.
- No hard deletes, ever.
- Swagger docs always available at `/docs`.
- All project runtime commands run inside containers; never on host OS.

[↑ Back to TOC](#table-of-contents)

---

## 9. Acceptance Criteria

### AC-01 — Module Completeness

All 17 modules listed in Section 4 are implemented and accessible via the sidebar.

### AC-02 — Status Transitions

Every status transition in the product spec is enforced. Invalid transitions return 422 with
`INVALID_TRANSITION` and the list of allowed next states.

### AC-03 — Tenant Isolation

A user authenticated to Tenant A cannot read or modify any resource belonging to Tenant B.
Attempting to do so returns 404 (not 403, to avoid enumeration).

### AC-04 — Archive Integrity

1. No domain record is ever hard-deleted from the database.
2. Archived records are excluded from all list queries.
3. Updating an archived record returns 409 `ARCHIVED`.

### AC-05 — Audit Completeness

Every INSERT, UPDATE, STATUS_CHANGE, and archive operation produces an `audit_log` row with
a populated diff.

### AC-06 — Role Enforcement

All permission boundaries in the product spec are enforced. Attempting an operation without
the required role returns 403 `FORBIDDEN`.

### AC-07 — Visual Parity

The rebuilt UI matches the dark theme, sidebar layout, navigation grouping, card/table patterns,
badge colouring, chart styling, and brand elements of the current application.

### AC-08 — Dashboards

Both the Overview and Stats dashboards return the same operational signals as the current app,
with support for 30/90/180/365-day ranges on Stats.

### AC-09 — API Documentation

Swagger UI is accessible at `/docs` without authentication. All routes have tags and summaries.

### AC-10 — Guide Presence

The TPS guide and glossary are embedded in the app and accessible from the sidebar.

[↑ Back to TOC](#table-of-contents)

---

## 10. Out of Scope

The following items are explicitly **not** in scope for the initial rebuild:

| Item | Reason |
|---|---|
| New product features | Rebuild first; iterate after |
| Light mode / theme switching | Current product is dark-only |
| Native file / image hosting | Photo URLs remain external references |
| Email notifications | Not present in current product |
| Public API / webhooks | Not present in current product |
| Mobile native apps | Web-only |
| External auth providers (OAuth, SSO) | Custom JWT is current pattern |
| Reporting / PDF export | Partial feature; deferred |
| Real-time / websocket | Not present in current product |

[↑ Back to TOC](#table-of-contents)

---

© 2026 UncleJS — Licensed under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)
