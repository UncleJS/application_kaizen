# Kaizen Platform — Phased Rebuild Plan

> Companion to `REBUILD_PRODUCT_SPEC.md` and `REBUILD_PRD.md`.
> Each phase is independently deployable and verifiable. No phase assumes the next is complete.

---

## Guiding Principles

- **Monorepo-first**: Single Bun workspace with packages `db`, `shared`, `api`, `web`.
- **Schema before routes**: DB migrations are always applied before any API work in a phase.
- **Archive-only lifecycle**: No hard deletes — ever. Every table has `archivedAt` / `isActive`.
- **Spec-first API**: OpenAPI YAML is written before route implementation. Swagger UI always lives at `/docs`.
- **Container-first dev**: All runtime commands inside `kaizen-dev` container. Never on host OS.
- **Dark-first UI**: All UI is built against the high-contrast dark theme from day one.
- **Incremental verification**: Each phase ends with a runnable QA checklist.

---

## Stack Reference

| Layer | Technology |
|---|---|
| Frontend | Next.js 14 (App Router), React, Tailwind CSS, shadcn/ui |
| Backend | Bun + Elysia, OpenAPI spec-first, Swagger at `/docs` |
| Database | MariaDB 10.11+, Drizzle ORM, migrations via `drizzle-kit` |
| Auth | JWT (HS256, 8h expiry), jti denylist, bcrypt passwords |
| Deploy | Rootless Podman + systemd Quadlet, no Docker |
| Monorepo | Bun workspaces — `packages/db`, `packages/shared`, `apps/api`, `apps/web` |

---

## Phase 0 — Foundation (Week 1)

**Goal**: Runnable skeleton: repo, containers, DB connection, health check.

### 0.1 Monorepo Scaffold
- Init Bun workspace with `package.json` at root
- Create packages: `packages/db`, `packages/shared`, `apps/api`, `apps/web`
- Add shared `tsconfig.base.json`; each package/app extends it
- Add root `biome.json` for linting + formatting

### 0.2 Container Setup
- `Containerfile.dev` — single dev image (Next.js + Elysia + MariaDB client)
- `.quadlet/kaizen-dev.container` — Quadlet unit for dev environment
- `.quadlet/kaizen-mariadb.container` — MariaDB container with named volume
- `.env.example` with all required vars documented

### 0.3 Database Bootstrap
- `packages/db/src/client.ts` — Drizzle + MariaDB2 connection
- `packages/db/drizzle.config.ts` — migration config
- First migration: empty baseline (just verifies connection)
- Seed script stub: `packages/db/src/seed/index.ts`

### 0.4 API Skeleton
- Elysia app in `apps/api/src/index.ts`
- `GET /health` → `{ status: "ok", ts: <ISO> }`
- Swagger UI enabled at `/docs`, `openapi.json` at `/openapi.json`
- Plugin structure: `cors`, `jwt`, `swagger` wired up

### 0.5 Web Skeleton
- Next.js app in `apps/web`
- Tailwind + shadcn installed, dark theme CSS variables set in `globals.css`
- Root layout with `ThemeProvider`
- Placeholder home page → redirects to `/login`

### ✅ Phase 0 Exit Criteria
- `podman exec kaizen-dev bun run dev` starts both API and web without errors
- `GET /health` returns 200
- `/docs` renders Swagger UI
- MariaDB connection succeeds
- Dark theme visible in browser

---

## Phase 1 — Auth & Tenant Bootstrap (Week 2)

**Goal**: Login works end-to-end; multi-tenant model is established in DB.

### 1.1 Schema — Auth & Tenants
Migration adds:
- `tenants` — id, name, slug, plan, isActive, archivedAt, createdAt, updatedAt
- `users` — id, tenantId (FK nullable for super_admin), email, passwordHash, firstName, lastName, isActive, archivedAt, createdAt, updatedAt
- `roles` — lkp_roles (seeded: super_admin=50, admin=40, manager=30, contributor=20, viewer=10)
- `user_roles` — userId, roleId, tenantId, isActive
- `revoked_tokens` — jti, userId, expiresAt, revokedAt

### 1.2 Seed — Roles & Super Admin
- Seed all 5 roles with correct rank values
- Seed one `super_admin` user (email + hashed password from env vars)
- Seed one demo tenant with admin user

### 1.3 API — Auth Routes
OpenAPI spec written first, then implemented:
- `POST /auth/login` — email+password → JWT (8h, HS256, jti claim)
- `POST /auth/logout` — revoke jti into `revoked_tokens`
- `GET /auth/me` — return current user + roles
- Rate limiting: 8 attempts / 15 min per IP+email+tenant
- Middleware: `requireAuth`, `requireRole(minRank)`

### 1.4 API — Tenant & User Management
- `GET /tenants` (super_admin only)
- `POST /tenants` — provision new tenant
- `GET /tenants/:id/users`
- `POST /tenants/:id/users` — create user in tenant
- `PATCH /tenants/:id/users/:uid` — update user
- `DELETE /tenants/:id/users/:uid` → archive only (`archivedAt = now()`)

### 1.5 Web — Login Page
- `/login` page: email + password form
- JWT stored in `httpOnly` cookie
- Redirect to `/dashboard` on success
- Error states: invalid credentials, rate limited, account inactive

### 1.6 Web — App Shell
- `(app)` route group with layout
- Sidebar nav (collapsed on mobile)
- Top bar: tenant name, user avatar, logout button
- Auth guard: redirect to `/login` if no valid JWT

### ✅ Phase 1 Exit Criteria
- Login/logout round-trip works with JWT cookie
- `/auth/me` returns correct user + roles
- Super admin can create a tenant and users via API
- App shell renders with sidebar; unauthenticated users redirected to `/login`
- Swagger shows all auth + tenant endpoints

---

## Phase 2 — Lookup Tables & Admin UI (Week 3)

**Goal**: All seeded reference data is queryable; admin can manage tenant-level lookups.

### 2.1 Schema — All Lookup Tables
Migration adds all `lkp_*` tables:
- `lkp_item_statuses`, `lkp_priorities`, `lkp_item_types`, `lkp_waste_types`
- `lkp_impact_levels`, `lkp_likelihood_levels`, `lkp_effort_levels`
- `lkp_audit_categories`, `lkp_action_types`, `lkp_rca_methods`
- `lkp_pillars`, `lkp_vsm_types`, `lkp_kpi_frequencies`
- All tables: id, tenantId (null = global), code, label, sortOrder, isActive, isSystem, createdAt, updatedAt

### 2.2 Seed — All Global Lookups
Seed complete set of system defaults (tenantId=null):
- Statuses: draft, submitted, under_review, in_progress, on_hold, completed, rejected, archived
- Status transition map seeded / enforced in shared constants
- Priorities: critical, high, medium, low
- Waste types: all 8 TPS wastes + digital variants
- All other lookup tables with full seed data from reference implementation

### 2.3 API — Lookup Endpoints
- `GET /lookups/:table` — list active rows (global + tenant-specific merged)
- `POST /lookups/:table` (admin+) — create tenant-specific entry
- `PATCH /lookups/:table/:id` (admin+) — update label/sortOrder/isActive
- `DELETE /lookups/:table/:id` (admin+) → archive only; block if `isSystem=true`

### 2.4 Web — Admin Lookup Management
- `/admin/lookups` page: table picker, editable list
- Inline edit for label + sort order
- Toggle active/inactive
- Cannot edit/delete `isSystem=true` rows (UI disables controls)

### 2.5 Web — Areas & Teams
- Schema: `areas` (id, tenantId, name, description, isActive), `teams` (id, tenantId, areaId, name, isActive)
- API: full CRUD (archive on delete)
- UI: `/admin/areas` — nested area → team list, add/edit dialogs

### ✅ Phase 2 Exit Criteria
- All lookup tables seeded; `GET /lookups/lkp_item_statuses` returns 8 statuses
- Admin can create a tenant-specific priority; it appears merged with globals
- `isSystem=true` rows cannot be archived via UI or API (returns 403/422)
- Areas + Teams CRUD functional

---

## Phase 3 — Items Core (Weeks 4–5)

**Goal**: The central improvement item lifecycle works end-to-end.

### 3.1 Schema — Items
Migration adds:
- `items` — id, tenantId, refNumber (KZ-YYYY-NNNN), title, description, statusId, priorityId, typeId, pillarId, areaId, teamId, ownerId, reportedById, dueDate, completedAt, archivedAt, createdAt, updatedAt
- `audit_log` — id, tenantId, userId, action, tableName, recordId, oldValues (JSON), newValues (JSON), createdAt

### 3.2 Ref Number Generation
- Per-tenant atomic counter: `tenant_sequences` table (tenantId, year, lastSeq)
- Format: `KZ-YYYY-NNNN` (zero-padded to 4 digits)
- Generated on insert, never editable

### 3.3 API — Item CRUD
- `GET /items` — list with filters: statusId, priorityId, typeId, areaId, teamId, ownerId, search (title/refNumber), pagination
- `POST /items` — create; auto-assigns refNumber; initial status = `draft`
- `GET /items/:id` — full item detail
- `PATCH /items/:id` — update allowed fields; triggers audit log
- `DELETE /items/:id` → archive only

### 3.4 API — Status Transitions
- `POST /items/:id/transition`
- Body: `{ fromStatusCode, toStatusCode, toStatusId }`
- Validates allowed transitions from `ITEM_STATUS_TRANSITIONS` map
- `fromStatusCode` must match current DB state (prevents stale transitions)
- Audit log entry on every transition

### 3.5 Web — Items List Page
- `/items` — filterable, sortable table
- Filter bar: status (multi-select chips), priority, type, area, search
- Columns: ref number, title, status badge, priority badge, owner, due date, updated
- Row click → item detail drawer or dedicated page
- "New Item" button → create dialog

### 3.6 Web — Item Detail Page
- `/items/:id` — full detail view
- Header: ref number, title, status badge, priority, type, pillar
- Fields: description, area/team, owner, due date, reported by
- Status transition button (shows valid next statuses only)
- Audit trail tab (chronological log entries)

### ✅ Phase 3 Exit Criteria
- Create item → gets `KZ-2026-0001` ref number
- Status transition draft → submitted succeeds; invalid transition (e.g. draft → completed) returns 422
- `fromStatusCode` mismatch returns 409
- Items list filters work; search by ref number works
- Audit log records every field change and transition

---

## Phase 4 — Actions & RCA (Week 6)

**Goal**: Countermeasures (actions) and root cause analysis tools are functional.

### 4.1 Schema — Actions
- `actions` — id, tenantId, itemId, title, description, typeId, assigneeId, dueDate, completedAt, statusId, archivedAt, createdAt, updatedAt

### 4.2 Schema — RCA
- `rca_sessions` — id, tenantId, itemId, methodId, summary, createdById, archivedAt, createdAt, updatedAt
- `rca_why_entries` — id, sessionId, level (1–5), statement, order, createdAt
- `rca_contributors` — id, sessionId, userId, role, createdAt

### 4.3 API — Actions
- `GET /items/:id/actions`
- `POST /items/:id/actions`
- `PATCH /items/:id/actions/:aid`
- `DELETE /items/:id/actions/:aid` → archive only
- Action status: open, in_progress, completed, cancelled (own status machine)

### 4.4 API — RCA
- `GET /items/:id/rca`
- `POST /items/:id/rca` — create session with method
- `PATCH /items/:id/rca/:rid` — update summary
- `POST /items/:id/rca/:rid/whys` — add why entry
- `PATCH /items/:id/rca/:rid/whys/:wid` — update why entry
- `DELETE /items/:id/rca/:rid/whys/:wid` → archive
- `POST /items/:id/rca/:rid/contributors` — add contributor
- `DELETE /items/:id/rca/:rid/contributors/:cid` → remove (archive)

### 4.5 Web — Actions Panel
- Actions tab on item detail page
- List of actions with status badges, assignee, due date
- Inline add/edit dialog
- Mark complete button

### 4.6 Web — RCA Panel
- RCA tab on item detail page
- Method selector (5-Whys, Fishbone, Fault Tree, etc.)
- 5-Whys: vertical chain of why inputs (levels 1–5)
- Contributors list with role labels
- Summary text area

### ✅ Phase 4 Exit Criteria
- Actions CRUD works; completing an action updates `completedAt`
- RCA session created; 5 why entries added in order; contributors assigned
- Archived actions/whys do not appear in GET responses
- UI shows actions + RCA tabs on item detail

---

## Phase 5 — Risk Assessment & KPIs (Week 7)

**Goal**: Risk scoring and KPI tracking are operational.

### 5.1 Schema — Risk
- `item_risk` — id, tenantId, itemId, impactId (FK lkp_impact_levels), likelihoodId (FK lkp_likelihood_levels), effortId, riskScore (computed: impactId × likelihoodId), notes, assessedById, assessedAt, archivedAt, createdAt, updatedAt

### 5.2 Schema — KPIs
- `kpis` — id, tenantId, title, description, unit, frequencyId, targetValue, baselineValue, ownerId, pillarId, isActive, archivedAt, createdAt, updatedAt
- `kpi_readings` — id, kpiId, tenantId, value, readingDate, notes, recordedById, archivedAt, createdAt, updatedAt

### 5.3 API — Risk
- `GET /items/:id/risk`
- `POST /items/:id/risk` — upsert risk record; auto-computes riskScore
- `PATCH /items/:id/risk/:rid`

### 5.4 API — KPIs
- `GET /kpis` — list with filters: pillarId, ownerId, frequencyId
- `POST /kpis` — create
- `PATCH /kpis/:id`
- `DELETE /kpis/:id` → archive
- `GET /kpis/:id/readings`
- `POST /kpis/:id/readings` — add reading
- `PATCH /kpis/:id/readings/:rid`
- `DELETE /kpis/:id/readings/:rid` → archive

### 5.5 Web — Risk Panel
- Risk tab on item detail page
- Impact × Likelihood matrix selector (3×3 or 5×5 grid UI)
- Risk score displayed with color coding (low/medium/high/critical)
- Effort selector; notes field

### 5.6 Web — KPIs Page
- `/kpis` — list of KPIs with trend sparklines
- KPI detail page: readings history table + line chart
- Add reading dialog
- Filter by pillar, frequency, owner

### ✅ Phase 5 Exit Criteria
- Risk score = impactId × likelihoodId auto-computed on save
- KPI with 3 readings shows correct chart
- Risk color bands: ≤4 low, ≤9 medium, ≤16 high, >16 critical

---

## Phase 6 — Audit Checklists (Week 8)

**Goal**: 5S and custom audit templates + runs are fully functional.

### 6.1 Schema — Audit
- `audit_templates` — id, tenantId, title, categoryId, description, isActive, isSystem, archivedAt, createdAt, updatedAt
- `audit_template_items` — id, templateId, question, sortOrder, isActive, createdAt, updatedAt
- `audit_runs` — id, tenantId, templateId, areaId, teamId, conductedById, runDate, score, maxScore, notes, archivedAt, createdAt, updatedAt
- `audit_run_items` — id, runId, templateItemId, score (0–4), notes, createdAt, updatedAt

### 6.2 Seed — Audit Templates
- Seed standard 5S template with 25 canonical questions across 5 categories
- `isSystem=true` on seeded templates

### 6.3 API — Templates
- `GET /audit/templates` — list active templates
- `POST /audit/templates` (admin+) — create custom template
- `PATCH /audit/templates/:id` — update title/description; PATCH items array (deactivate removed, upsert retained)
- `DELETE /audit/templates/:id` → archive (block if isSystem)
- `GET /audit/templates/:id/items`

### 6.4 API — Runs
- `GET /audit/runs` — list with filters: templateId, areaId, dateRange
- `POST /audit/runs` — create run; backfill items from template if run has 0 items (idempotent)
- `GET /audit/runs/:id` — full run with items
- `PATCH /audit/runs/:id` — update notes/runDate
- `PATCH /audit/runs/:id/items/:iid` — score an item (0–4); recompute run score
- `DELETE /audit/runs/:id` → archive

### 6.5 Score Computation
- `score` = sum of all item scores
- `maxScore` = count(active items) × 4
- Percentage = (score / maxScore) × 100
- Recomputed on every item score update

### 6.6 Web — Audit Pages
- `/audit/templates` — template list + create/edit
- `/audit/templates/:id` — template item editor (drag-to-reorder)
- `/audit/runs` — run list with score% badges
- `/audit/runs/new` — run wizard: pick template → area/team → date → score items
- `/audit/runs/:id` — run detail with per-item scoring + overall score gauge

### ✅ Phase 6 Exit Criteria
- 5S template seeded with 25 items
- Create run → items backfilled from template
- Score all items → run score computed correctly
- Template PATCH deactivates removed items (not deletes)
- System templates cannot be archived

---

## Phase 7 — Advanced Tools (A3, VSM, 5S Standalone) (Week 9)

**Goal**: Structured problem-solving and lean mapping tools are operational.

### 7.1 Schema — A3
- `a3_reports` — id, tenantId, itemId (optional), title, background, currentCondition, targetCondition, analysis, countermeasures, implementationPlan, followUp, ownerId, statusId, archivedAt, createdAt, updatedAt

### 7.2 Schema — VSM
- `vsm_maps` — id, tenantId, title, description, typeId, ownerId, archivedAt, createdAt, updatedAt
- `vsm_process_steps` — id, mapId, name, cycleTime, waitTime, defectRate, operators, sortOrder, isActive, createdAt, updatedAt
- `vsm_metrics` — id, mapId, metricKey, value, unit, notes, createdAt, updatedAt

### 7.3 Schema — 5S Standalone
- `fives_assessments` — id, tenantId, areaId, conductedById, sort, setInOrder, shine, standardize, sustain, totalScore, notes, assessedAt, archivedAt, createdAt, updatedAt

### 7.4 API — A3
- Full CRUD: `GET/POST /a3`, `GET/PATCH/DELETE /a3/:id`
- Link to item: `PATCH /a3/:id` accepts `itemId`

### 7.5 API — VSM
- `GET/POST /vsm`, `GET/PATCH/DELETE /vsm/:id`
- `GET/POST /vsm/:id/steps`, `PATCH/DELETE /vsm/:id/steps/:sid`
- `GET/POST /vsm/:id/metrics`, `PATCH/DELETE /vsm/:id/metrics/:mid`

### 7.6 API — 5S Assessments
- `GET/POST /5s`, `GET/PATCH/DELETE /5s/:id`
- totalScore = sort + setInOrder + shine + standardize + sustain (each 0–20)

### 7.7 Web — A3 Page
- `/a3` list; `/a3/:id` full-page structured form
- 8-section A3 layout matching the lean standard
- Link to improvement item

### 7.8 Web — VSM Page
- `/vsm` list; `/vsm/:id` canvas with process steps
- Step cards: cycle time, wait time, defect rate, operators
- Total lead time and value-added time computed

### 7.9 Web — 5S Assessment
- `/5s` — list of assessments
- Assessment form: 5 pillars × numeric score + overall notes

### ✅ Phase 7 Exit Criteria
- A3 CRUD works; links to item
- VSM with 3 steps computes total lead time correctly
- 5S assessment saves all 5 pillar scores; totalScore computed

---

## Phase 8 — Dashboard & Stats (Week 10)

**Goal**: Tenant and personal dashboards with charts are live.

### 8.1 API — Stats Endpoints
- `GET /stats/overview` — counts: total items, by status, by priority, open actions, overdue items
- `GET /stats/trends` — items created per week (last 12 weeks)
- `GET /stats/by-area` — item counts grouped by area
- `GET /stats/by-pillar` — item counts grouped by pillar
- `GET /stats/audit-scores` — average audit run scores per template over time
- `GET /stats/kpi-summary` — KPIs with latest reading vs target

### 8.2 Web — Dashboard
- `/dashboard` — landing page after login
- Summary cards: open items, overdue, completed this month, average audit score
- Trend chart: items created/closed per week (line chart)
- Status distribution: donut/pie chart
- Area breakdown: horizontal bar chart
- Recent activity feed (last 10 audit log entries)

### 8.3 Web — Stats Page
- `/stats` — deeper analytics
- Pillar distribution chart
- KPI summary table with trend indicators (↑ ↓ →)
- Audit score trend by template

### ✅ Phase 8 Exit Criteria
- Dashboard loads in <2s with real data
- All 6 stat endpoints return correct aggregated data
- Charts render correctly on dark background
- Overdue count is accurate (dueDate < today AND status not completed/archived)

---

## Phase 9 — TPS Guide & Help Content (Week 11)

**Goal**: In-app TPS methodology guide is navigable.

### 9.1 Content
- 10 MDX guide pages (01–10) + glossary (existing content to be migrated)
- Topics: TPS overview, 5S, Kaizen events, A3, VSM, KPIs, PDCA, 8 Wastes, Standard Work, Visual Management

### 9.2 Web — Guide Pages
- `/guide` — index with card grid
- `/guide/[slug]` — rendered MDX with sidebar TOC
- Prev/next navigation between chapters
- Glossary page with alphabetical index

### ✅ Phase 9 Exit Criteria
- All 10 chapters + glossary render without errors
- TOC links jump to correct headings
- Prev/next navigation works correctly

---

## Phase 10 — Hardening, QA & Prod Deploy (Week 12)

**Goal**: Production-ready: security, performance, observability, deployment.

### 10.1 Security Hardening
- Rate limiting on all mutating endpoints (not just auth)
- Input validation with Elysia TypeBox on every route
- CORS locked to allowed origins (env var)
- JWT jti denylist cleanup job (cron: delete expired entries)
- Password strength enforcement (min 8 chars, 1 upper, 1 number)
- Sensitive fields redacted from audit log (passwordHash)

### 10.2 Performance
- DB indexes: all FK columns, `tenantId` on every table, `archivedAt`, `createdAt`
- Pagination enforced on all list endpoints (max 100 per page)
- `GET /stats/*` endpoints cached in-memory (60s TTL)

### 10.3 Observability
- Structured JSON logging (request id, tenantId, userId, duration, status)
- `GET /health` extended: DB ping + response time
- Error boundary in web app: user-friendly error page

### 10.4 Prod Containerfiles
- `Containerfile.web` — Next.js standalone build
- `Containerfile.api` — Bun production build
- `.quadlet/kaizen-web.container` — port 14855
- `.quadlet/kaizen-api.container` — internal network only
- `.quadlet/kaizen-mariadb.container` — named volume, no host port exposure

### 10.5 Pre-Deploy Gate
```bash
podman exec kaizen-dev bun run --filter '@kaizen/web' build:check
```
Must exit 0 before any prod build.

### 10.6 Prod Deploy
```bash
# Web
podman build -f Containerfile.web -t localhost/kaizen-web:latest .
podman restart kaizen-web

# API
podman build -f Containerfile.api -t localhost/kaizen-api:latest .
podman restart kaizen-api
```

### ✅ Phase 10 Exit Criteria
- `build:check` exits 0 with zero TypeScript errors
- All endpoints validated with TypeBox — malformed requests return 422
- Prod containers start and `/health` returns 200
- Login, create item, transition status, run audit — all verified in prod

---

## Timeline Summary

| Phase | Focus | Duration |
|---|---|---|
| 0 | Foundation | Week 1 |
| 1 | Auth & Tenants | Week 2 |
| 2 | Lookups & Admin | Week 3 |
| 3 | Items Core | Weeks 4–5 |
| 4 | Actions & RCA | Week 6 |
| 5 | Risk & KPIs | Week 7 |
| 6 | Audit Checklists | Week 8 |
| 7 | A3, VSM, 5S | Week 9 |
| 8 | Dashboard & Stats | Week 10 |
| 9 | TPS Guide | Week 11 |
| 10 | Hardening & Prod | Week 12 |

Total: **12 weeks** for a full production-ready rebuild.

---

## Dependency Graph

```
Phase 0 (Foundation)
  └── Phase 1 (Auth + Tenants)
        └── Phase 2 (Lookups + Admin)
              └── Phase 3 (Items Core)         ← unlocks most of the app
                    ├── Phase 4 (Actions + RCA)
                    ├── Phase 5 (Risk + KPIs)
                    ├── Phase 6 (Audit)
                    └── Phase 7 (A3, VSM, 5S)
                          └── Phase 8 (Dashboard)
                                └── Phase 9 (Guide)
                                      └── Phase 10 (Hardening + Prod)
```

Phases 4–7 can be developed in parallel by separate engineers after Phase 3 is complete.
