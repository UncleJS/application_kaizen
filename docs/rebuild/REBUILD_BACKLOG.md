# Kaizen Platform — Rebuild Backlog

[![License: CC BY-SA 4.0](https://img.shields.io/badge/License-CC%20BY--SA%204.0-lightgrey.svg)](../../LICENSE.md) [![Status: Historical](https://img.shields.io/badge/Status-Historical-lightgrey)](../../README.md) [![API: Elysia + Bun](https://img.shields.io/badge/API-Elysia%20%2B%20Bun-f6c90e?logo=bun)](https://elysiajs.com/) [![DB: MariaDB](https://img.shields.io/badge/DB-MariaDB%20%2B%20Drizzle-003545?logo=mariadb)](https://mariadb.org/)

> **Historical document.** This is a planning/reference snapshot and may describe superseded architecture (for example Next.js, or earlier session and auth details). The current system is described in the [README](../../README.md) and the code.


> Epics, user stories, and acceptance criteria aligned to the phased plan.
> Priority: **P0** = must-have (MVP), **P1** = important, **P2** = nice-to-have.

---

## Table of Contents

- [Epic 0 — Foundation](#epic-0--foundation)
  - [E0-S1 · Monorepo scaffold (P0)](#e0-s1--monorepo-scaffold-p0)
  - [E0-S2 · Dev container (P0)](#e0-s2--dev-container-p0)
  - [E0-S3 · Health check endpoint (P0)](#e0-s3--health-check-endpoint-p0)
  - [E0-S4 · Swagger UI always-on (P0)](#e0-s4--swagger-ui-always-on-p0)
- [Epic 1 — Auth & Tenant Bootstrap](#epic-1--auth--tenant-bootstrap)
  - [E1-S1 · Login (P0)](#e1-s1--login-p0)
  - [E1-S2 · Logout & token revocation (P0)](#e1-s2--logout--token-revocation-p0)
  - [E1-S3 · Current user endpoint (P0)](#e1-s3--current-user-endpoint-p0)
  - [E1-S4 · Multi-tenant data isolation (P0)](#e1-s4--multi-tenant-data-isolation-p0)
  - [E1-S5 · Tenant provisioning (P0)](#e1-s5--tenant-provisioning-p0)
  - [E1-S6 · User management (P0)](#e1-s6--user-management-p0)
  - [E1-S7 · Login page UI (P0)](#e1-s7--login-page-ui-p0)
  - [E1-S8 · App shell & sidebar (P0)](#e1-s8--app-shell--sidebar-p0)
- [Epic 2 — Lookups & Admin](#epic-2--lookups--admin)
  - [E2-S1 · Global lookup seeding (P0)](#e2-s1--global-lookup-seeding-p0)
  - [E2-S2 · Lookup API (P0)](#e2-s2--lookup-api-p0)
  - [E2-S3 · Tenant-specific lookups (P1)](#e2-s3--tenant-specific-lookups-p1)
  - [E2-S4 · Admin lookup UI (P1)](#e2-s4--admin-lookup-ui-p1)
  - [E2-S5 · Areas & teams (P0)](#e2-s5--areas--teams-p0)
- [Epic 3 — Items Core](#epic-3--items-core)
  - [E3-S1 · Create improvement item (P0)](#e3-s1--create-improvement-item-p0)
  - [E3-S2 · Item list with filters (P0)](#e3-s2--item-list-with-filters-p0)
  - [E3-S3 · Item detail view (P0)](#e3-s3--item-detail-view-p0)
  - [E3-S4 · Edit item (P0)](#e3-s4--edit-item-p0)
  - [E3-S5 · Status transitions (P0)](#e3-s5--status-transitions-p0)
  - [E3-S6 · Archive item (P0)](#e3-s6--archive-item-p0)
- [Epic 4 — Actions & RCA](#epic-4--actions--rca)
  - [E4-S1 · Actions CRUD (P0)](#e4-s1--actions-crud-p0)
  - [E4-S2 · RCA session (P0)](#e4-s2--rca-session-p0)
  - [E4-S3 · 5-Whys entries (P0)](#e4-s3--5-whys-entries-p0)
  - [E4-S4 · RCA contributors (P1)](#e4-s4--rca-contributors-p1)
- [Epic 5 — Risk & KPIs](#epic-5--risk--kpis)
  - [E5-S1 · Risk assessment (P0)](#e5-s1--risk-assessment-p0)
  - [E5-S2 · KPI definition (P0)](#e5-s2--kpi-definition-p0)
  - [E5-S3 · KPI readings (P0)](#e5-s3--kpi-readings-p0)
- [Epic 6 — Audit Checklists](#epic-6--audit-checklists)
  - [E6-S1 · Audit templates (P0)](#e6-s1--audit-templates-p0)
  - [E6-S2 · Conduct audit run (P0)](#e6-s2--conduct-audit-run-p0)
  - [E6-S3 · Audit run UI wizard (P0)](#e6-s3--audit-run-ui-wizard-p0)
- [Epic 7 — Advanced Tools](#epic-7--advanced-tools)
  - [E7-S1 · A3 report (P1)](#e7-s1--a3-report-p1)
  - [E7-S2 · Value Stream Map (P1)](#e7-s2--value-stream-map-p1)
  - [E7-S3 · 5S standalone assessment (P1)](#e7-s3--5s-standalone-assessment-p1)
- [Epic 8 — Dashboard & Stats](#epic-8--dashboard--stats)
  - [E8-S1 · Dashboard overview (P0)](#e8-s1--dashboard-overview-p0)
  - [E8-S2 · Stats analytics page (P1)](#e8-s2--stats-analytics-page-p1)
  - [E8-S3 · Stats API (P0)](#e8-s3--stats-api-p0)
- [Epic 9 — TPS Guide](#epic-9--tps-guide)
  - [E9-S1 · Guide content pages (P1)](#e9-s1--guide-content-pages-p1)
  - [E9-S2 · Glossary (P2)](#e9-s2--glossary-p2)
- [Epic 10 — Hardening & Production](#epic-10--hardening--production)
  - [E10-S1 · Input validation (P0)](#e10-s1--input-validation-p0)
  - [E10-S2 · Role-based access control (P0)](#e10-s2--role-based-access-control-p0)
  - [E10-S3 · DB indexes (P0)](#e10-s3--db-indexes-p0)
  - [E10-S4 · Structured logging (P1)](#e10-s4--structured-logging-p1)
  - [E10-S5 · Prod Containerfiles & Quadlet units (P0)](#e10-s5--prod-containerfiles--quadlet-units-p0)
- [Story Point Reference](#story-point-reference)
- [Backlog Summary](#backlog-summary)

---

## Epic 0 — Foundation

### E0-S1 · Monorepo scaffold (P0)
**As a** developer  
**I want** a Bun monorepo with `packages/db`, `packages/shared`, `apps/api`, `apps/web`  
**So that** all packages share types and can be built/tested together

**Acceptance Criteria:**
- [ ] Root `package.json` declares workspaces for all packages and apps
- [ ] `tsconfig.base.json` at root; each package extends it
- [ ] `biome.json` at root with lint + format rules
- [ ] `bun install` at root installs all workspace dependencies
- [ ] `bun run dev` at root starts both API (port 3001) and web (port 3000)

---

### E0-S2 · Dev container (P0)
**As a** developer  
**I want** a `Containerfile.dev` and Quadlet unit  
**So that** the full dev environment runs in a rootless Podman container

**Acceptance Criteria:**
- [ ] `Containerfile.dev` builds without errors
- [ ] `.quadlet/kaizen-dev.container` defines the service with named volumes
- [ ] `.quadlet/kaizen-mariadb.container` defines the DB with a named volume
- [ ] `podman exec kaizen-dev bun run dev` starts the app
- [ ] No bind mounts; source code is COPYed in

---

### E0-S3 · Health check endpoint (P0)
**As a** ops engineer  
**I want** `GET /health` to return API and DB status  
**So that** I can verify the service is alive

**Acceptance Criteria:**
- [ ] Returns `200 { status: "ok", db: "ok", ts: "<ISO>" }`
- [ ] Returns `503 { status: "degraded", db: "error" }` if DB is unreachable
- [ ] Appears in Swagger UI at `/docs`

---

### E0-S4 · Swagger UI always-on (P0)
**As a** developer  
**I want** Swagger UI at `/docs` and the spec at `/openapi.json`  
**So that** all endpoints are self-documented

**Acceptance Criteria:**
- [ ] `/docs` renders Swagger UI with all registered routes
- [ ] `/openapi.json` returns valid OpenAPI 3.0 JSON
- [ ] Both endpoints require no authentication
- [ ] Available in dev and prod

[↑ Back to TOC](#table-of-contents)

---

## Epic 1 — Auth & Tenant Bootstrap

### E1-S1 · Login (P0)
**As a** user  
**I want** to log in with email and password  
**So that** I can access my tenant's data

**Acceptance Criteria:**
- [ ] `POST /auth/login` with valid credentials returns JWT (HS256, 8h expiry, jti claim)
- [ ] JWT is set as `httpOnly` cookie
- [ ] Invalid credentials return `401` with generic message (no user enumeration)
- [ ] After 8 failed attempts in 15 min from same IP+email+tenant → `429`
- [ ] Rate limit counter resets after 15 min window

---

### E1-S2 · Logout & token revocation (P0)
**As a** user  
**I want** to log out and have my token immediately invalidated  
**So that** my session cannot be reused after I log out

**Acceptance Criteria:**
- [ ] `POST /auth/logout` inserts jti into `revoked_tokens` table
- [ ] Subsequent requests with the same JWT return `401`
- [ ] Cookie is cleared on logout
- [ ] Expired jti entries are cleaned up by a scheduled job

---

### E1-S3 · Current user endpoint (P0)
**As a** frontend  
**I want** `GET /auth/me` to return the authenticated user  
**So that** the UI can display the user's name, roles, and tenant

**Acceptance Criteria:**
- [ ] Returns `{ id, email, firstName, lastName, tenantId, roles: [{code, rank}] }`
- [ ] Returns `401` if unauthenticated or token is revoked
- [ ] Role list includes all active roles for the user in their tenant

---

### E1-S4 · Multi-tenant data isolation (P0)
**As a** tenant admin  
**I want** my data to be completely isolated from other tenants  
**So that** tenants cannot see each other's data

**Acceptance Criteria:**
- [ ] Every DB query includes `WHERE tenantId = :tenantId` from JWT
- [ ] API returns `404` (not `403`) when a resource belongs to a different tenant
- [ ] Super admin can query across tenants (no tenantId filter applied)
- [ ] Integration test: user from tenant A cannot read tenant B's items

---

### E1-S5 · Tenant provisioning (P0)
**As a** super admin  
**I want** to create a new tenant with an initial admin user  
**So that** I can onboard new organizations

**Acceptance Criteria:**
- [ ] `POST /tenants` creates tenant + seeds tenant-specific lookup defaults
- [ ] Initial admin user is created with hashed password
- [ ] `isActive=false` tenants cannot log in (returns `403`)
- [ ] Tenant slug is unique; duplicate slug returns `409`

---

### E1-S6 · User management (P0)
**As a** tenant admin  
**I want** to create and manage users in my tenant  
**So that** I can control who has access

**Acceptance Criteria:**
- [ ] `POST /tenants/:id/users` creates user with specified role
- [ ] `PATCH /tenants/:id/users/:uid` updates name, email, role, isActive
- [ ] Deactivating a user (`isActive=false`) does not delete them
- [ ] `DELETE /tenants/:id/users/:uid` sets `archivedAt`; user cannot log in
- [ ] Cannot archive the last active admin of a tenant

---

### E1-S7 · Login page UI (P0)
**As a** user  
**I want** a login page with email and password fields  
**So that** I can authenticate in the browser

**Acceptance Criteria:**
- [ ] Renders at `/login` with dark theme
- [ ] Shows validation errors inline (required, invalid email format)
- [ ] Shows "Invalid credentials" on 401 without revealing which field is wrong
- [ ] Shows "Too many attempts" on 429 with retry-after time
- [ ] Redirects to `/dashboard` on success
- [ ] Unauthenticated routes redirect to `/login`

---

### E1-S8 · App shell & sidebar (P0)
**As a** user  
**I want** a persistent sidebar with navigation  
**So that** I can move between sections of the app

**Acceptance Criteria:**
- [ ] Sidebar shows: Dashboard, Items, KPIs, Audit, A3, VSM, 5S, Guide, Admin
- [ ] Active route is highlighted
- [ ] Sidebar collapses to icon-only on mobile
- [ ] Tenant name displayed in sidebar header
- [ ] User avatar + logout in sidebar footer or top bar

[↑ Back to TOC](#table-of-contents)

---

## Epic 2 — Lookups & Admin

### E2-S1 · Global lookup seeding (P0)
**As a** system  
**I want** all lookup tables seeded with system defaults on first run  
**So that** new tenants immediately have a usable set of reference data

**Acceptance Criteria:**
- [ ] Seed is idempotent (safe to run multiple times)
- [ ] All `isSystem=true` rows cannot be archived or deleted
- [ ] Includes: 8 statuses, 4 priorities, 8 waste types, 5 impact levels, 5 likelihood levels, 3 effort levels, 5 roles, 6 pillars, 3 VSM types, 4 KPI frequencies, 5 RCA methods, 5 audit categories
- [ ] Status transition map is enforced in shared constants

---

### E2-S2 · Lookup API (P0)
**As a** frontend  
**I want** `GET /lookups/:table` to return active lookup rows  
**So that** forms can populate dropdowns dynamically

**Acceptance Criteria:**
- [ ] Returns global rows (tenantId=null) merged with tenant-specific rows
- [ ] Only `isActive=true` rows returned by default
- [ ] Sorted by `sortOrder ASC`
- [ ] Supports query param `?includeInactive=true` for admin use
- [ ] Returns `404` for unknown table name

---

### E2-S3 · Tenant-specific lookups (P1)
**As a** tenant admin  
**I want** to add custom lookup values (e.g. custom waste types)  
**So that** the platform fits our terminology

**Acceptance Criteria:**
- [ ] `POST /lookups/:table` creates a row with `tenantId` = caller's tenant
- [ ] Cannot create rows with `isSystem=true` (API strips it)
- [ ] `PATCH /lookups/:table/:id` updates label and sortOrder
- [ ] `DELETE /lookups/:table/:id` archives (`archivedAt = now()`); blocks if `isSystem=true`

---

### E2-S4 · Admin lookup UI (P1)
**As a** tenant admin  
**I want** a UI to manage lookup values  
**So that** I can customise reference data without API calls

**Acceptance Criteria:**
- [ ] `/admin/lookups` lists all configurable lookup tables
- [ ] Selecting a table shows its rows in an editable list
- [ ] Add new row inline; save on blur or explicit save button
- [ ] Toggle active/inactive toggle on each row
- [ ] `isSystem=true` rows show a lock icon; controls disabled

---

### E2-S5 · Areas & teams (P0)
**As a** tenant admin  
**I want** to define areas and teams  
**So that** items can be attributed to organisational units

**Acceptance Criteria:**
- [ ] `GET/POST /areas`, `PATCH/DELETE /areas/:id`
- [ ] `GET/POST /areas/:id/teams`, `PATCH/DELETE /areas/:id/teams/:tid`
- [ ] Archive on delete; archived rows excluded from lists
- [ ] Area name unique within tenant; team name unique within area
- [ ] `/admin/areas` UI: nested accordion of areas → teams

[↑ Back to TOC](#table-of-contents)

---

## Epic 3 — Items Core

### E3-S1 · Create improvement item (P0)
**As a** contributor  
**I want** to submit a new improvement idea  
**So that** it enters the improvement pipeline

**Acceptance Criteria:**
- [ ] `POST /items` creates item with `status = draft`, auto-assigned `refNumber`
- [ ] `refNumber` format: `KZ-YYYY-NNNN` (year = creation year, seq per tenant per year)
- [ ] Required fields: title, typeId; optional: description, priorityId, areaId, teamId, ownerId, dueDate
- [ ] Returns `422` if required fields missing
- [ ] Creates audit log entry: action=`item.created`

---

### E3-S2 · Item list with filters (P0)
**As a** user  
**I want** to browse and filter the items list  
**So that** I can find relevant improvement items quickly

**Acceptance Criteria:**
- [ ] `GET /items` supports filters: `statusId`, `priorityId`, `typeId`, `areaId`, `teamId`, `ownerId`, `search` (title/refNumber)
- [ ] Default sort: `createdAt DESC`
- [ ] Pagination: `page` + `pageSize` (max 100); response includes `total`, `page`, `pageSize`
- [ ] Archived items excluded unless `?includeArchived=true` passed
- [ ] UI: `/items` table with filter bar, status badge chips, column sort

---

### E3-S3 · Item detail view (P0)
**As a** user  
**I want** to view all details of an item on a dedicated page  
**So that** I can understand the full context of an improvement

**Acceptance Criteria:**
- [ ] `GET /items/:id` returns full item with resolved lookup labels
- [ ] `/items/:id` page shows: header (refNumber, title, status, priority), all fields, audit trail tab
- [ ] Audit trail shows chronological entries: timestamp, user, action, changed fields
- [ ] Page title includes refNumber (e.g. "KZ-2026-0042 — Fix conveyor alignment")

---

### E3-S4 · Edit item (P0)
**As a** contributor  
**I want** to edit an item's details  
**So that** I can keep the information accurate

**Acceptance Criteria:**
- [ ] `PATCH /items/:id` accepts any subset of editable fields
- [ ] Non-editable fields: `refNumber`, `tenantId`, `createdAt`, `reportedById`
- [ ] Creates audit log entry with `oldValues` / `newValues` diff
- [ ] Returns `404` if item not found in tenant
- [ ] Viewer role cannot edit (returns `403`)

---

### E3-S5 · Status transitions (P0)
**As a** manager  
**I want** to move an item through defined workflow stages  
**So that** the improvement lifecycle is tracked accurately

**Acceptance Criteria:**
- [ ] `POST /items/:id/transition` body: `{ fromStatusCode, toStatusCode, toStatusId }`
- [ ] Validates transition against `ITEM_STATUS_TRANSITIONS` map; invalid → `422`
- [ ] `fromStatusCode` must match current DB status; mismatch → `409 Conflict`
- [ ] Sets `completedAt` when transitioning to `completed`
- [ ] Audit log entry created for every transition
- [ ] UI: transition button shows only valid next statuses

---

### E3-S6 · Archive item (P0)
**As a** manager  
**I want** to archive items that are no longer relevant  
**So that** the active list stays clean

**Acceptance Criteria:**
- [ ] `DELETE /items/:id` sets `archivedAt = now()` and transitions status to `archived`
- [ ] Archived items excluded from default list view
- [ ] Item is recoverable by a super_admin (set `archivedAt = null`)
- [ ] Audit log entry: action=`item.archived`

[↑ Back to TOC](#table-of-contents)

---

## Epic 4 — Actions & RCA

### E4-S1 · Actions CRUD (P0)
**As a** contributor  
**I want** to attach countermeasure actions to an item  
**So that** the team knows what needs to be done

**Acceptance Criteria:**
- [ ] `GET /items/:id/actions` returns active actions for the item
- [ ] `POST /items/:id/actions` creates action with `status=open`
- [ ] `PATCH /items/:id/actions/:aid` updates title, description, assigneeId, dueDate, status
- [ ] Completing an action sets `completedAt = now()`
- [ ] `DELETE /items/:id/actions/:aid` archives the action
- [ ] Actions belong to tenant; cross-tenant access returns `404`

---

### E4-S2 · RCA session (P0)
**As a** analyst  
**I want** to create a root cause analysis session for an item  
**So that** the team can systematically identify underlying causes

**Acceptance Criteria:**
- [ ] `POST /items/:id/rca` creates a session with `methodId` (e.g. 5-Whys, Fishbone)
- [ ] One active session per item (second `POST` returns `409` if one exists; archive old first)
- [ ] Session has a `summary` text field for overall findings
- [ ] `GET /items/:id/rca` returns session with why entries and contributors

---

### E4-S3 · 5-Whys entries (P0)
**As a** analyst  
**I want** to record up to 5 sequential "why" statements  
**So that** the causal chain is documented

**Acceptance Criteria:**
- [ ] `POST /items/:id/rca/:rid/whys` adds a why entry with `level` (1–5) and `statement`
- [ ] Maximum 5 entries per session; 6th `POST` returns `422`
- [ ] `PATCH /items/:id/rca/:rid/whys/:wid` updates statement
- [ ] `DELETE /items/:id/rca/:rid/whys/:wid` archives entry (does not shift levels)
- [ ] UI: vertical stack of numbered why inputs

---

### E4-S4 · RCA contributors (P1)
**As a** analyst  
**I want** to record who contributed to the RCA  
**So that** accountability is tracked

**Acceptance Criteria:**
- [ ] `POST /items/:id/rca/:rid/contributors` adds a user with a `role` label (e.g. "Facilitator")
- [ ] `DELETE /items/:id/rca/:rid/contributors/:cid` archives the contributor record
- [ ] UI shows contributor chips with name + role on RCA panel

[↑ Back to TOC](#table-of-contents)

---

## Epic 5 — Risk & KPIs

### E5-S1 · Risk assessment (P0)
**As a** manager  
**I want** to assess the risk of an improvement item  
**So that** high-risk items are prioritised

**Acceptance Criteria:**
- [ ] `POST /items/:id/risk` creates risk record; `riskScore = impactId × likelihoodId` (auto-computed)
- [ ] `PATCH /items/:id/risk/:rid` updates impact/likelihood/effort; recomputes riskScore
- [ ] Risk bands: ≤4 low, 5–9 medium, 10–16 high, >16 critical
- [ ] UI: matrix selector with colour-coded cells; score badge updates live

---

### E5-S2 · KPI definition (P0)
**As a** manager  
**I want** to define KPIs that track improvement outcomes  
**So that** we measure whether changes are having an effect

**Acceptance Criteria:**
- [ ] `POST /kpis` creates KPI with title, unit, frequencyId, targetValue, baselineValue, pillarId
- [ ] KPI names unique within tenant
- [ ] `PATCH /kpis/:id` updates all fields
- [ ] `DELETE /kpis/:id` archives (does not delete readings)
- [ ] UI: `/kpis` list page with pillar filter

---

### E5-S3 · KPI readings (P0)
**As a** contributor  
**I want** to record periodic KPI readings  
**So that** we can track progress over time

**Acceptance Criteria:**
- [ ] `POST /kpis/:id/readings` records value + readingDate + notes
- [ ] `readingDate` must be unique per KPI (no duplicate dates)
- [ ] `PATCH /kpis/:id/readings/:rid` updates value and notes
- [ ] `DELETE /kpis/:id/readings/:rid` archives the reading
- [ ] UI: readings table + line chart; target line shown on chart

[↑ Back to TOC](#table-of-contents)

---

## Epic 6 — Audit Checklists

### E6-S1 · Audit templates (P0)
**As a** admin  
**I want** to manage audit checklist templates  
**So that** consistent audits are conducted across the organisation

**Acceptance Criteria:**
- [ ] `GET /audit/templates` returns active templates with item count
- [ ] `POST /audit/templates` creates custom template with items array
- [ ] `PATCH /audit/templates/:id` updates title; items array is diffed: added items inserted, removed items deactivated, retained items upserted by id
- [ ] `DELETE /audit/templates/:id` archives template; blocks if `isSystem=true`
- [ ] System 5S template with 25 items is seeded on first run

---

### E6-S2 · Conduct audit run (P0)
**As a** auditor  
**I want** to conduct an audit run against a template  
**So that** the current state is scored and recorded

**Acceptance Criteria:**
- [ ] `POST /audit/runs` creates run; if run has 0 items, backfills from template (idempotent)
- [ ] `PATCH /audit/runs/:id/items/:iid` records score (0–4) and notes; recomputes run score
- [ ] `score = SUM(item scores)`, `maxScore = COUNT(active items) × 4`
- [ ] `percentage = ROUND((score / maxScore) × 100, 1)`
- [ ] Completed run shows score%, date, area, team, conducted by
- [ ] `DELETE /audit/runs/:id` archives run; items not deleted

---

### E6-S3 · Audit run UI wizard (P0)
**As a** auditor  
**I want** a guided form to score each checklist item  
**So that** the audit is easy to complete on a tablet or desktop

**Acceptance Criteria:**
- [ ] Step 1: select template, area, team, date
- [ ] Step 2: score each item 0–4 with optional notes
- [ ] Progress indicator shows items scored / total
- [ ] Step 3: review summary with score gauge + submit
- [ ] Cannot submit if any item is unscored (UI validates)

[↑ Back to TOC](#table-of-contents)

---

## Epic 7 — Advanced Tools

### E7-S1 · A3 report (P1)
**As a** engineer  
**I want** to create an A3 structured problem-solving report  
**So that** complex problems are analysed in a standard format

**Acceptance Criteria:**
- [ ] `POST /a3` creates A3 with 8 text sections: background, currentCondition, targetCondition, analysis, countermeasures, implementationPlan, followUp, summary
- [ ] A3 can be linked to an item via `itemId` (optional)
- [ ] `PATCH /a3/:id` updates any section
- [ ] `DELETE /a3/:id` archives
- [ ] UI: `/a3/:id` full-page 2-column layout mirroring the lean A3 template

---

### E7-S2 · Value Stream Map (P1)
**As a** engineer  
**I want** to create a VSM with process steps and metrics  
**So that** waste in a process flow is visible

**Acceptance Criteria:**
- [ ] `POST /vsm` creates map with title, typeId (current/future/ideal)
- [ ] `POST /vsm/:id/steps` adds step with cycleTime, waitTime, defectRate, operators
- [ ] Steps have sortOrder; `PATCH` updates order
- [ ] Total lead time = SUM(cycleTime + waitTime) across all active steps
- [ ] Value-added time = SUM(cycleTime) where step is value-added
- [ ] UI: horizontal step cards with computed totals in footer

---

### E7-S3 · 5S standalone assessment (P1)
**As a** auditor  
**I want** a quick 5S scoring form outside the full audit checklist  
**So that** I can record a rapid 5S score during a walk

**Acceptance Criteria:**
- [ ] `POST /5s` creates assessment with 5 pillar scores (0–20 each)
- [ ] `totalScore = sort + setInOrder + shine + standardize + sustain` (max 100)
- [ ] Links to an area
- [ ] `DELETE /5s/:id` archives
- [ ] UI: `/5s` form with 5 slider/number inputs + overall score gauge

[↑ Back to TOC](#table-of-contents)

---

## Epic 8 — Dashboard & Stats

### E8-S1 · Dashboard overview (P0)
**As a** manager  
**I want** a dashboard showing the current state of improvement activity  
**So that** I can see at a glance how the programme is progressing

**Acceptance Criteria:**
- [ ] Summary cards: open items count, overdue items count, completed this month, avg audit score (30 days)
- [ ] Trend chart: items created + closed per week for last 12 weeks (line chart)
- [ ] Status distribution: donut chart of all open items by status
- [ ] Recent activity: last 10 audit log entries (user, action, timestamp)
- [ ] All data is tenant-scoped

---

### E8-S2 · Stats analytics page (P1)
**As a** manager  
**I want** a deeper analytics page  
**So that** I can analyse improvement trends by pillar, area, and KPI

**Acceptance Criteria:**
- [ ] Pillar distribution: bar chart of items by pillar
- [ ] Area breakdown: horizontal bar of open items per area
- [ ] KPI summary table: KPI name, latest value, target, trend indicator (↑ ↓ →)
- [ ] Audit score trend: line chart of avg score per template over last 6 months
- [ ] Overdue = dueDate < today AND status NOT IN (completed, archived)

---

### E8-S3 · Stats API (P0)
**As a** frontend  
**I want** aggregated stats endpoints  
**So that** the dashboard doesn't require the client to do heavy computation

**Acceptance Criteria:**
- [ ] `GET /stats/overview` — item counts by status, overdue count, open action count
- [ ] `GET /stats/trends` — created + closed counts per week for last 12 weeks
- [ ] `GET /stats/by-area` — item counts by areaId (active items only)
- [ ] `GET /stats/by-pillar` — item counts by pillarId
- [ ] `GET /stats/audit-scores` — avg score% per template per month (last 6 months)
- [ ] `GET /stats/kpi-summary` — each KPI with latestValue, targetValue, trend direction
- [ ] All endpoints require auth; all scoped to caller's tenant

[↑ Back to TOC](#table-of-contents)

---

## Epic 9 — TPS Guide

### E9-S1 · Guide content pages (P1)
**As a** user  
**I want** to access in-app TPS methodology guides  
**So that** I can learn lean techniques without leaving the platform

**Acceptance Criteria:**
- [ ] 10 chapters rendered from MDX files
- [ ] `/guide` index shows all chapters as cards with title + summary
- [ ] `/guide/[slug]` renders chapter with sidebar table of contents
- [ ] TOC links anchor to correct headings
- [ ] Prev / Next navigation between chapters

---

### E9-S2 · Glossary (P2)
**As a** user  
**I want** a searchable glossary of lean terms  
**So that** I can quickly look up unfamiliar terminology

**Acceptance Criteria:**
- [ ] `/guide/glossary` renders alphabetical list of terms
- [ ] Each term has a definition and optional "see also" links
- [ ] Search input filters terms in real time (client-side)
- [ ] Terms link back to relevant guide chapters

[↑ Back to TOC](#table-of-contents)

---

## Epic 10 — Hardening & Production

### E10-S1 · Input validation (P0)
**As a** security engineer  
**I want** all API inputs validated with TypeBox schemas  
**So that** malformed data never reaches the database

**Acceptance Criteria:**
- [ ] Every route body and query param has a TypeBox schema
- [ ] Missing required fields → `422 Unprocessable Entity` with field-level errors
- [ ] String length limits enforced (title ≤ 255, description ≤ 4000)
- [ ] Numeric ranges enforced (scores 0–4, risk levels 1–5)

---

### E10-S2 · Role-based access control (P0)
**As a** security engineer  
**I want** every endpoint to enforce minimum role rank  
**So that** users cannot perform actions above their permission level

**Acceptance Criteria:**
- [ ] Viewer (rank 10): read-only on all resources
- [ ] Contributor (rank 20): create/edit items, actions, readings
- [ ] Manager (rank 30): status transitions, archive items, create KPIs
- [ ] Admin (rank 40): user management, lookup management, create templates
- [ ] Super admin (rank 50): cross-tenant access, tenant provisioning
- [ ] Insufficient rank → `403 Forbidden`

---

### E10-S3 · DB indexes (P0)
**As a** db engineer  
**I want** all foreign keys and filter columns indexed  
**So that** queries scale beyond 10,000 rows per tenant

**Acceptance Criteria:**
- [ ] Index on `tenantId` for every table that has it
- [ ] Index on all FK columns
- [ ] Index on `archivedAt`, `createdAt`, `dueDate` for filter/sort queries
- [ ] Composite index on `(tenantId, archivedAt)` for list queries
- [ ] `EXPLAIN` on list query shows index use (no full table scans)

---

### E10-S4 · Structured logging (P1)
**As a** ops engineer  
**I want** structured JSON logs from the API  
**So that** I can correlate errors across requests

**Acceptance Criteria:**
- [ ] Every request logged: `{ requestId, method, path, tenantId, userId, durationMs, status }`
- [ ] Errors logged with stack trace at `error` level
- [ ] `requestId` propagated to all downstream log lines
- [ ] Log level configurable via `LOG_LEVEL` env var

---

### E10-S5 · Prod Containerfiles & Quadlet units (P0)
**As a** ops engineer  
**I want** production container definitions  
**So that** the app can be deployed to a RHEL 10 server

**Acceptance Criteria:**
- [ ] `Containerfile.web` produces a Next.js standalone build
- [ ] `Containerfile.api` produces a Bun production build
- [ ] `.quadlet/kaizen-web.container` exposes port 14855
- [ ] `.quadlet/kaizen-api.container` on internal network only
- [ ] `podman exec kaizen-dev bun run --filter '@kaizen/web' build:check` exits 0 before any prod build
- [ ] Both containers start healthy after `podman restart`

[↑ Back to TOC](#table-of-contents)

---

## Story Point Reference

| Estimate | Meaning |
|---|---|
| 1 | Trivial — 1–2 hours |
| 2 | Small — half a day |
| 3 | Medium — 1 day |
| 5 | Large — 2–3 days |
| 8 | XL — full sprint item, should be split |

[↑ Back to TOC](#table-of-contents)

---

## Backlog Summary

| Epic | Stories | Priority |
|---|---|---|
| E0 Foundation | 4 | P0 |
| E1 Auth & Tenants | 8 | P0 |
| E2 Lookups & Admin | 5 | P0–P1 |
| E3 Items Core | 6 | P0 |
| E4 Actions & RCA | 4 | P0–P1 |
| E5 Risk & KPIs | 3 | P0 |
| E6 Audit Checklists | 3 | P0 |
| E7 Advanced Tools | 3 | P1 |
| E8 Dashboard & Stats | 3 | P0–P1 |
| E9 TPS Guide | 2 | P1–P2 |
| E10 Hardening & Prod | 5 | P0–P1 |
| **Total** | **50** | |

[↑ Back to TOC](#table-of-contents)

---

© 2026 UncleJS — Licensed under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)
