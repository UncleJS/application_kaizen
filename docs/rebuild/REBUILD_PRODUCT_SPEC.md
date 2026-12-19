# Kaizen — Full Product Specification

[![License: CC BY-SA 4.0](https://img.shields.io/badge/License-CC%20BY--SA%204.0-lightgrey.svg)](../../LICENSE.md) [![Status: Historical](https://img.shields.io/badge/Status-Historical-lightgrey)](../../README.md) [![API: Elysia + Bun](https://img.shields.io/badge/API-Elysia%20%2B%20Bun-f6c90e?logo=bun)](https://elysiajs.com/) [![DB: MariaDB](https://img.shields.io/badge/DB-MariaDB%20%2B%20Drizzle-003545?logo=mariadb)](https://mariadb.org/)

> **Historical document.** This is a planning/reference snapshot and may describe superseded architecture (for example Next.js, or earlier session and auth details). The current system is described in the [README](../../README.md) and the code.


> **Purpose:** Complete reverse-engineered specification of the Kaizen continuous improvement
> platform. Use this document as the authoritative reference for a full rebuild.
> Source files: `apps/api/src/routes/*.ts`, `apps/api/src/tests/*.ts`,
> `packages/db/src/schema/*.ts`, `packages/db/src/seed/data.ts`,
> `packages/shared/src/index.ts`, `apps/web/src/app/(app)/**/*`.

---

## Table of Contents

- [1. Product Overview](#1-product-overview)
  - [Core Product Principles](#core-product-principles)
  - [Embedded Guide](#embedded-guide)
- [2. Tenant Model](#2-tenant-model)
  - [Tenant Fields](#tenant-fields)
  - [Tenant Rules](#tenant-rules)
- [3. User & Role Model](#3-user--role-model)
  - [User Fields](#user-fields)
  - [Tenant Membership (tenant_users)](#tenant-membership-tenant_users)
  - [Role Hierarchy](#role-hierarchy)
  - [Permission Matrix](#permission-matrix)
- [4. Authentication & Sessions](#4-authentication--sessions)
  - [Login Flow](#login-flow)
  - [JWT Payload](#jwt-payload)
  - [Logout](#logout)
  - [Rate Limiting](#rate-limiting)
  - [Public Endpoints (no auth required)](#public-endpoints-no-auth-required)
- [5. Global Business Rules](#5-global-business-rules)
  - [Tenant Isolation](#tenant-isolation)
  - [Assignee, Team, and Area Validation](#assignee-team-and-area-validation)
  - [Archive-Only Deletion](#archive-only-deletion)
  - [Audit Log](#audit-log)
  - [Pagination](#pagination)
  - [Search Input Sanitisation](#search-input-sanitisation)
  - [Risk Scoring](#risk-scoring)
- [6. Lookup & Reference Data](#6-lookup--reference-data)
  - [Lookup Tables](#lookup-tables)
  - [Status Catalogs by Entity Type](#status-catalogs-by-entity-type)
- [7. Domain Modules](#7-domain-modules)
  - [7.1 Items](#71-items)
  - [7.2 Actions](#72-actions)
  - [7.3 Root Cause Analysis (RCA)](#73-root-cause-analysis-rca)
  - [7.4 Benefits](#74-benefits)
  - [7.5 Waste Observations](#75-waste-observations)
  - [7.6 Kaizen Events](#76-kaizen-events)
  - [7.7 A3 Reports](#77-a3-reports)
  - [7.8 KPIs](#78-kpis)
  - [7.9 5S Audits](#79-5s-audits)
  - [7.10 Value Stream Maps (VSM)](#710-value-stream-maps-vsm)
- [8. Dashboards & Analytics](#8-dashboards--analytics)
  - [Overview Dashboard (GET /dashboard)](#overview-dashboard-get-dashboard)
  - [Stats Dashboard (GET /dashboard/stats?days=N)](#stats-dashboard-get-dashboardstatsdaysn)
- [9. Admin Module](#9-admin-module)
  - [User Management (admin+)](#user-management-admin)
  - [Areas (admin+)](#areas-admin)
  - [Teams (admin+)](#teams-admin)
  - [Tenant Management (super_admin only)](#tenant-management-super_admin-only)
- [10. Audit & Archive Policy](#10-audit--archive-policy)
  - [Audit Log (audit_log)](#audit-log-audit_log)
  - [Revoked Tokens (revoked_tokens)](#revoked-tokens-revoked_tokens)
  - [Archive Pattern](#archive-pattern)
- [11. UI Specification](#11-ui-specification)
  - [Theme](#theme)
  - [Brand](#brand)
  - [Layout](#layout)
  - [Navigation Groups](#navigation-groups)
  - [Page Pattern: List](#page-pattern-list)
  - [Page Pattern: Detail](#page-pattern-detail)
  - [Page Pattern: Create/Edit](#page-pattern-createedit)
  - [Badge Variants](#badge-variants)
  - [Role Badge Colors](#role-badge-colors)
  - [Table Conventions](#table-conventions)
  - [Timestamp Formatting](#timestamp-formatting)
  - [Fonts](#fonts)
- [12. API Contract Conventions](#12-api-contract-conventions)
  - [Base URL](#base-url)
  - [Response Envelope](#response-envelope)
  - [Standard HTTP Status Codes](#standard-http-status-codes)
  - [Error Codes (selected)](#error-codes-selected)

---

## 1. Product Overview

Kaizen is a **multi-tenant continuous improvement platform** designed for teams practicing
Lean/TPS methodologies. It provides a unified operational system for capturing, tracking,
analysing, and measuring workplace improvements.

### Core Product Principles

| Principle | Rule |
|---|---|
| Measurable | Every improvement must have an owner and a measurable outcome |
| Owned | Every record must have an assignee from the same tenant |
| Traceable | Every mutation is captured in an immutable audit log |
| Reversible | No operational data is hard-deleted; archive-only lifecycle |
| Isolated | All data is scoped to the tenant that owns it |

### Embedded Guide

The platform includes a first-class in-app **TPS Guide** and **Glossary** — these are product
features, not external documentation. They cover TPS Introduction, JIT & Jidoka, Kaizen
Philosophy, 3M (Muda/Muri/Mura), Value Stream Mapping, 5S, A3 Problem Solving, Standard Work,
KPIs, and Running Kaizen Events.

[↑ Back to TOC](#table-of-contents)

---

## 2. Tenant Model

A **tenant** represents an organisation's workspace. All data belongs to exactly one tenant.

### Tenant Fields

| Field | Type | Rules |
|---|---|---|
| `id` | integer PK | auto-increment |
| `name` | varchar(255) | min 2 chars, required |
| `slug` | varchar(100) | min 2 chars, pattern `^[a-z0-9-]+$`, globally unique |
| `logoUrl` | varchar(512) | optional |
| `isActive` | boolean | default true; inactive tenants cannot log in |
| `archivedAt` | timestamp | soft archive only |
| `archivedBy` | integer FK | user who archived |

### Tenant Rules

1. Slug is globally unique and immutable after creation.
2. Tenant provisioning is **super_admin only**.
3. Archiving a tenant is soft — data is preserved.
4. A public endpoint lists active tenants and resolves slugs for the login page (no auth required).
5. Active tenant check: `isActive = true AND archivedAt IS NULL`.

[↑ Back to TOC](#table-of-contents)

---

## 3. User & Role Model

### User Fields

| Field | Type | Rules |
|---|---|---|
| `id` | integer PK | |
| `email` | varchar(255) | lowercase, unique globally |
| `passwordHash` | varchar(512) | bcrypt cost 12 |
| `firstName` | varchar(128) | required |
| `lastName` | varchar(128) | required |
| `isSuperAdmin` | boolean | platform-wide flag, set only by super_admin |
| `isActive` | boolean | must be true to login |
| `lastLoginAt` | timestamp | updated on each successful login (non-fatal) |
| `archivedAt` | timestamp | soft archive |

### Tenant Membership (`tenant_users`)

A user can belong to multiple tenants, each with an independent role.

| Field | Rules |
|---|---|
| `tenantId` | FK to tenants |
| `userId` | FK to users |
| `roleId` | FK to `lkp_role` |
| `isActive` | boolean; false = suspended membership |
| `archivedAt` | soft archive |

Active membership check: `isActive = true AND archivedAt IS NULL`.

### Role Hierarchy

Roles are **ranked**. Higher rank inherits lower-rank access.

| Role Code | Rank | Description |
|---|---|---|
| `super_admin` | 50 | Platform-wide; bypasses tenant isolation |
| `admin` | 40 | Full tenant admin; users, areas, teams |
| `manager` | 30 | Archive authority; operational leadership |
| `contributor` | 20 | Create and update working records |
| `viewer` | 10 | Read-only access |

Role enforcement: `ROLE_RANK[userRole] >= ROLE_RANK[requiredRole]`.

### Permission Matrix

| Operation | Min Role |
|---|---|
| Read any entity | viewer |
| Create items, actions, RCA, A3, benefits, waste, VSM, KPIs, kaizen events | contributor |
| Create/update audit templates and runs | contributor |
| Archive (soft delete) any domain record | manager |
| Manage users, areas, teams | admin |
| Manage tenants, provision workspace | super_admin |

[↑ Back to TOC](#table-of-contents)

---

## 4. Authentication & Sessions

### Login Flow

1. Client resolves workspace slug via `GET /tenants/by-slug/:slug` (public).
2. Client posts `{ email, password, tenantId }` to `POST /auth/login`.
3. Server checks: user exists, `isActive = true`, `archivedAt IS NULL`.
4. Server verifies password with `Bun.password.verify` (bcrypt).
5. Server loads tenant membership; membership must be `isActive = true`.
6. Server issues signed JWT (HS256) and updates `lastLoginAt`.

### JWT Payload

```ts
{
  sub: number,          // user ID
  jti: string,          // UUID for revocation
  email: string,
  tenantId: number,
  tenantName: string,
  roleCode: string,
  firstName: string,
  lastName: string,
  isSuperAdmin: boolean,
  iat: number,          // issued-at (unix seconds)
  exp: number,          // expiry (unix seconds)
}
```

Default expiry: **8 hours** (`JWT_EXPIRES_IN_SECONDS`, env-configurable).

### Logout

`POST /auth/logout` adds the token's `jti` to `revoked_tokens`. Every request validates the
`jti` against the denylist. Revoked tokens are rejected with 401 immediately.

### Rate Limiting

- Max **8 failed login attempts** per 15-minute rolling window.
- Rate limit key: `IP | email | tenantId`.
- Returns HTTP 429 when exceeded.
- Counter resets on successful login.
- IP read from `x-forwarded-for` or `x-real-ip`.

### Public Endpoints (no auth required)

- `GET /tenants/public` — list active tenants for login dropdown.
- `GET /tenants/by-slug/:slug` — resolve tenant name and logo before login.
- `POST /auth/login`

[↑ Back to TOC](#table-of-contents)

---

## 5. Global Business Rules

These rules apply to every module.

### Tenant Isolation

1. Every query is filtered by `tenantId = user.tenantId`.
2. Resources not found **or** belonging to another tenant return 404 (indistinguishable).
3. `super_admin` bypasses tenant checks and can access any tenant.
4. `requireTenant(user, resource.tenantId)` is called on every GET/PATCH/DELETE.

### Assignee, Team, and Area Validation

| Reference | Validation | Error Code |
|---|---|---|
| `assignedTo` (any entity) | `isActiveTenantMember(tenantId, userId)` | `INVALID_ASSIGNEE` |
| `teamId` (items, actions, events, KPIs) | `isTenantTeam(tenantId, teamId)` | `INVALID_TEAM` |
| `areaId` (items, actions, events, waste, VSM, KPIs) | `isTenantArea(tenantId, areaId)` | `INVALID_AREA` |
| `categoryId` (items) | active + tenant-scoped or global | `INVALID_CATEGORY` |
| `parentId` (areas) | must exist in same tenant; cannot self-reference | `INVALID_PARENT_AREA` |
| Team `leaderId` | `isActiveTenantMember` | `INVALID_LEADER` |

All return HTTP 422.

### Archive-Only Deletion

1. **No hard deletes** on any domain table.
2. Archive sets `archivedAt = NOW()` and `archivedBy = user.sub`.
3. Archived records are **excluded from all list queries** (`archivedAt IS NULL`).
4. Attempts to **update an archived record** return HTTP 409 `ARCHIVED`.
5. Archiving an already-archived record is idempotent (returns success).
6. Minimum role to archive: **manager**.

### Audit Log

Every mutating operation (INSERT, UPDATE, STATUS_CHANGE, DELETE/archive, RESTORE) writes a
row to `audit_log`. The log is **append-only**; no UPDATE or DELETE ever targets it.

Audit entry fields: `tenantId`, `entityType`, `entityId`, `action`, `changedBy`, `changedAt`,
`diff` (JSON `{field: {old, new}}`), `note`.

### Pagination

Default page size: 20. Maximum page size: 100. All list responses return:
```json
{ "success": true, "data": [...], "pagination": { "page", "pageSize", "total", "totalPages" } }
```

### Search Input Sanitisation

Search strings are limited to 50 characters. SQL wildcard characters (`%`, `_`) are escaped
before use in LIKE queries.

### Risk Scoring

When both `impactId` and `likelihoodId` are set on an item, `riskScore = impactId × likelihoodId`
is computed and stored automatically.

[↑ Back to TOC](#table-of-contents)

---

## 6. Lookup & Reference Data

All configurable lists use `lkp_*` tables. Lookups support:
- `tenantId = null` → system default, shared across all tenants.
- `tenantId = X` → tenant-specific override or addition.
- `isSystem = true` → shipped default; cannot be deleted by tenant.
- `isActive = false` → soft-disable without removing.

### Lookup Tables

| Table | Scoping | Contents |
|---|---|---|
| `lkp_item_type` | tenant or global | Improvement Idea, Problem/Defect, Incident, Near Miss, Kaizen Event, Suggestion, Project |
| `lkp_category` | tenant or global | Quality, Safety, Delivery, Cost, People/Morale, Environment, Compliance, Capacity, Process Design |
| `lkp_status` | global, per `entityType` | See status catalogs below |
| `lkp_priority` | global | Critical, High, Medium, Low |
| `lkp_impact` | global | Negligible, Minor, Moderate, Significant, Major, Critical |
| `lkp_likelihood` | global | Rare, Unlikely, Possible, Likely, Almost Certain |
| `lkp_rca_method` | tenant or global | 5-Why, Ishikawa/Fishbone, Fault Tree, 8D, Pareto, FMEA, Simple |
| `lkp_rca_category` | tenant or global | Process, People, Equipment, Material, Environment, Measurement, Management |
| `lkp_benefit_type` | tenant or global | Cost Saving, Time Saving, Quality Improvement, Safety, Capacity, Waste Reduction, Compliance, Morale, Other |
| `lkp_waste_type` | global | 8 DOWNTIME wastes (muda) + Overburden (muri) + Unevenness (mura) |
| `lkp_role` | global | super_admin, admin, manager, contributor, viewer |
| `lkp_s_pillar` | global | Sort, Set in Order, Shine, Standardise, Sustain |
| `lkp_vsm_node_type` | global | Process, Inventory, Supplier, Customer, Kaizen Burst, Data Box, Timeline |
| `lkp_vsm_edge_type` | global | Push, Pull/Kanban, Information Flow, Manual Info Flow |
| `lkp_vsm_map_state` | global | Current State, Future State |

### Status Catalogs by Entity Type

**Item statuses**

| Code | Label | Color |
|---|---|---|
| `draft` | Draft | #6b7280 |
| `submitted` | Submitted | #3b82f6 |
| `under_review` | Under Review | #8b5cf6 |
| `accepted` | Accepted | #06b6d4 |
| `in_progress` | In Progress | #f59e0b |
| `verified` | Verified | #10b981 |
| `closed` | Closed | #22c55e |
| `rejected` | Rejected | #ef4444 |
| `on_hold` | On Hold | #f97316 |

**Action statuses:** `not_started`, `in_progress`, `blocked`, `complete`, `cancelled`

**RCA statuses:** `draft`, `in_review`, `approved`, `closed`

**Audit Run statuses:** `scheduled`, `in_progress`, `complete`

**Kaizen Event statuses:** `planned`, `in_progress`, `complete`, `cancelled`

**A3 statuses:** `draft`, `in_review`, `approved`, `closed`

[↑ Back to TOC](#table-of-contents)

---

## 7. Domain Modules

---

### 7.1 Items

Items are the central entity. They represent any improvement idea, problem, incident, near miss,
kaizen event, suggestion, or project.

#### Fields

| Field | Type | Rules |
|---|---|---|
| `tenantId` | int | required, tenant-scoped |
| `refNumber` | varchar(32) | auto-generated: `KZ-YYYY-NNNN` per tenant |
| `title` | varchar(512) | required, min 3 chars |
| `description` | text | optional |
| `itemTypeId` | FK lkp_item_type | required, must be active |
| `statusId` | FK lkp_status | required, entityType='item' |
| `categoryId` | FK lkp_category | optional, active + tenant-scoped or global |
| `priorityId` | FK lkp_priority | optional |
| `impactId` | FK lkp_impact | optional |
| `likelihoodId` | FK lkp_likelihood | optional |
| `riskScore` | int | computed = impactId × likelihoodId |
| `assignedTo` | FK users | required, active tenant member |
| `teamId` | FK teams | optional, must be tenant team |
| `areaId` | FK process_areas | optional, must be tenant area |
| `dueDate` | date | optional |
| `closedAt` | timestamp | set when status → `closed` |
| `verifiedAt` | timestamp | set when status → `verified` |
| `resolvedAt` | timestamp | set when status → `closed`, `verified`, or `rejected` |
| `archivedAt` | timestamp | soft archive (manager+) |

#### Status Transitions

```mermaid
stateDiagram-v2
    draft --> submitted
    submitted --> under_review
    under_review --> accepted
    under_review --> rejected
    accepted --> in_progress
    accepted --> rejected
    in_progress --> verified
    in_progress --> on_hold
    in_progress --> rejected
    on_hold --> submitted
    on_hold --> in_progress
    on_hold --> rejected
    verified --> closed
    rejected --> submitted
    rejected --> closed
```

Transition endpoint: `PATCH /items/:id/status`
- Body must include `toStatusId`, `toStatusCode`, `fromStatusCode` (prevents stale updates).
- Server validates the stored current status code matches `fromStatusCode`.
- Server validates the transition is in the allowed map.
- Optional `note` is stored in the audit log.

#### Timestamp Side Effects

| Target Status | Timestamps Set |
|---|---|
| `verified` | `verifiedAt = NOW()`, `resolvedAt = NOW()` |
| `closed` | `closedAt = NOW()`, `resolvedAt = NOW()` |
| `rejected` | `resolvedAt = NOW()` |

#### Item History

`GET /items/:id/history` returns the full audit log for the item, ordered by `changedAt` DESC.

---

### 7.2 Actions

Actions are tasks linked to items (or optionally to RCA records). They track discrete work needed
to resolve an issue.

#### Fields

| Field | Rules |
|---|---|
| `itemId` | FK items — optional link |
| `rcaId` | FK rca — optional link |
| `title` | required, min 3 chars |
| `description` | optional |
| `statusId` | required, entityType='action' |
| `priorityId` | optional |
| `assignedTo` | required, active tenant member |
| `teamId` | optional, tenant team |
| `dueDate` | date, optional |
| `completedAt` | set when status → `complete` |

#### Status Transitions

```
not_started → in_progress | cancelled
in_progress → blocked | complete | cancelled
blocked     → in_progress | cancelled
```

#### Overdue Logic

An action is overdue when: `dueDate < TODAY AND status NOT IN ('complete', 'cancelled')`.
`GET /actions?overdue=true` filters to overdue actions only.

---

### 7.3 Root Cause Analysis (RCA)

RCA records document the investigation of an item's root cause using a chosen methodology.

#### Fields

| Field | Rules |
|---|---|
| `itemId` | FK items — required |
| `name` | varchar(160), min 3 chars |
| `problemStatement` | text, min 10 chars |
| `methodId` | FK lkp_rca_method — required |
| `statusId` | FK lkp_status (entityType='rca') |
| `assignedTo` | required, active tenant member |
| `notes` | optional text |

#### 5-Whys (`rca_whys`)

Stored as an ordered chain. Each entry: `step` (integer), `why`, `because`.
Replaced atomically via `PUT /rca/:id/whys` — delete-and-reinsert.

#### Fishbone Contributors (`rca_contributors`)

Each contributor: `categoryId` (FK `lkp_rca_category`), `cause` (text), `note`.
Replaced atomically via `PUT /rca/:id/contributors`.

#### Status Transitions

```
draft    → in_review
in_review → approved | draft
approved  → closed
```

---

### 7.4 Benefits

Benefits quantify the measurable value delivered by an improvement item.

#### Fields

| Field | Rules |
|---|---|
| `itemId` | FK items — required |
| `benefitTypeId` | FK lkp_benefit_type |
| `unit` | varchar(64) — e.g. "hrs/week", "$/year" |
| `baselineValue` | varchar(64) |
| `targetValue` | varchar(64) |
| `actualValue` | varchar(64) |
| `measurementDate` | date |
| `assignedTo` | required, active tenant member |
| `verifiedBy` | FK users — optional (who signed off) |
| `verifiedAt` | timestamp |
| `notes` | text, optional |

---

### 7.5 Waste Observations

Waste observations capture instances of Muda, Muri, or Mura using the DOWNTIME taxonomy.

#### Fields

| Field | Rules |
|---|---|
| `wasteTypeId` | FK lkp_waste_type — required |
| `itemId` | FK items — optional linked item |
| `areaId` | FK process_areas — optional, tenant-scoped |
| `assignedTo` | required, active tenant member |
| `description` | text, optional |
| `observedAt` | date, optional |

The `threeM` classification (muda / muri / mura) is carried on the `lkp_waste_type` lookup.

---

### 7.6 Kaizen Events

Kaizen events are formal, time-boxed improvement workshops.

#### Fields

| Field | Rules |
|---|---|
| `title` | varchar(512), min 3 chars |
| `description` | text, optional |
| `areaId` | optional, tenant-scoped |
| `teamId` | optional, tenant team |
| `statusId` | entityType='kaizen_event' |
| `assignedTo` | required, active tenant member (event owner) |
| `startDate` | timestamp, optional |
| `endDate` | timestamp, optional |

#### Event–Item Links (`kaizen_event_items`)

Items are linked/unlinked via `POST /kaizen-events/:id/items`. Body: `{ itemIds: number[] }`.
Items must belong to the same tenant.

#### Status Transitions

```
planned     → in_progress | cancelled
in_progress → complete | cancelled
cancelled   → planned
```

---

### 7.7 A3 Reports

A3 reports follow the Toyota structured problem-solving format.

#### Fields

All section fields (`background`, `currentState`, `goal`, `rootCauseSummary`,
`countermeasures`, `implementationPlan`, `results`, `followUp`) are optional `text` columns.

| Field | Rules |
|---|---|
| `title` | varchar(512), min 3 chars |
| `itemId` | FK items — optional |
| `eventId` | FK kaizen_events — optional |
| `statusId` | entityType='a3' |
| `assignedTo` | required, active tenant member |
| `approvedBy` | FK users — optional |
| `approvedAt` | timestamp |

#### Status Transitions

```
draft     → in_review
in_review → approved | draft
approved  → closed
```

---

### 7.8 KPIs

KPIs define operational metrics for a team or area, with historical time-series entries.

#### KPI Definition Fields

| Field | Rules |
|---|---|
| `name` | varchar(255), required |
| `description` | optional text |
| `unit` | varchar(64) — e.g. "%" |
| `targetValue` | varchar(64) |
| `baselineValue` | varchar(64) |
| `direction` | `higher_better` or `lower_better` |
| `areaId` | optional, tenant-scoped |
| `teamId` | optional, tenant team |
| `assignedTo` | required, active tenant member |

#### KPI Entry Fields

| Field | Rules |
|---|---|
| `kpiId` | FK kpis |
| `value` | varchar(64), required |
| `note` | text, optional |
| `recordedAt` | timestamp, required |

---

### 7.9 5S Audits

#### Audit Templates

Templates define the checklist used for a 5S audit. Each template belongs to a tenant and can
be scoped to a process area.

Template fields: `name` (min 3), `description`, `areaId` (optional).

**Template Items** define individual checklist questions:

| Field | Rules |
|---|---|
| `sPillarId` | FK lkp_s_pillar — one of Sort, Set, Shine, Standardise, Sustain |
| `question` | text, min 5 chars |
| `guidance` | optional text |
| `maxScore` | int, default 5 |
| `sortOrder` | int |
| `isActive` | boolean — items can be deactivated without deletion |

Template item updates via `PATCH /audit-checklists/templates/:id`:
- Items with an `id` are updated in-place.
- Items without an `id` are inserted as new.
- Items present in DB but absent from the request body are **deactivated** (`isActive = false`), never deleted.

#### Audit Runs

A run is a single execution of a template.

| Field | Rules |
|---|---|
| `templateId` | FK audit_templates — must be non-archived, same tenant |
| `areaId` | optional, tenant-scoped |
| `statusId` | entityType='audit_run' |
| `assignedTo` | required, active tenant member (auditor) |
| `scheduledAt` | timestamp, optional |
| `conductedAt` | timestamp — set when `markComplete: true` on scoring |
| `totalScore` | int — sum of scored items |
| `maxScore` | int — computed from template at run creation |

**Run creation** pre-populates `audit_run_items` from all active template items.

**Backfill endpoint** (`POST /audit-checklists/runs/:id/backfill-items`):
- Inserts run items only if the run currently has **zero** items.
- Idempotent: returns success with `inserted: 0` if items already exist.
- Recomputes `maxScore` from template and updates run.
- Blocked on archived runs (409).

**Scoring** (`PATCH /audit-checklists/runs/:id/score`):
- Accepts array of `{ templateItemId, score, note?, photoUrl? }`.
- Updates each `audit_run_item` in-place.
- Recomputes and persists `totalScore` as sum of all scored items.
- If `markComplete: true`, sets `conductedAt = NOW()`.

---

### 7.10 Value Stream Maps (VSM)

VSM maps persist the canvas as nodes and edges.

#### Map Fields

| Field | Rules |
|---|---|
| `name` | varchar(255), required |
| `description` | optional |
| `areaId` | optional, tenant-scoped |
| `stateId` | FK lkp_vsm_map_state — `current` or `future` |
| `assignedTo` | required, active tenant member |

#### Nodes (`vsm_nodes`)

| Field | Notes |
|---|---|
| `nodeTypeId` | FK lkp_vsm_node_type |
| `label` | varchar(255) |
| `positionX`, `positionY` | canvas coordinates |
| `cycleTime`, `leadTime`, `inventory` | optional strings |
| `operators` | optional int |
| `metadata` | JSON for step-specific data |

#### Edges (`vsm_edges`)

| Field | Notes |
|---|---|
| `sourceId`, `targetId` | FK vsm_nodes |
| `edgeTypeId` | FK lkp_vsm_edge_type |
| `label` | optional varchar(128) |

Node/edge shapes and line styles are driven by the lookup tables to support renderer behaviour.

[↑ Back to TOC](#table-of-contents)

---

## 8. Dashboards & Analytics

### Overview Dashboard (`GET /dashboard`)

Surfaces operational signals for the current tenant:

| Widget | Description |
|---|---|
| My Open Items | Items assigned to the current user, not archived, not closed/verified |
| Overdue Actions | Actions where `dueDate < TODAY AND status NOT IN ('complete','cancelled')` |
| Recent Activity | Latest audit log entries across all entities |
| Items by Status | Count per status code |
| Workload | Items per assignee |
| Upcoming Due Dates | Items with due dates in the next N days |
| Latest Kaizen Events | Most recent events |

### Stats Dashboard (`GET /dashboard/stats?days=N`)

Supports `days` parameter: 30, 90, 180, 365.

| Chart | Data |
|---|---|
| Item Pipeline | Opened vs closed per calendar month |
| Benefit Realisation | Target vs actual per benefit type |
| RCA Themes | Count of items per RCA category (pie) |
| Waste Heatmap | Count per waste type (horizontal bar) |
| Actions Health | Open / overdue / closed counts |
| 5S Score Trend | Average audit run score per month |
| Ownership Health | Open and overdue count per user (top 10) |

[↑ Back to TOC](#table-of-contents)

---

## 9. Admin Module

### User Management (admin+)

- `GET /users` — list active tenant members.
- `POST /users` — create new user and add to tenant, or add existing user to tenant.
- `PATCH /users/:id` — update name, email, password, role, `isActive`.
- `DELETE /users/:id/tenants/:tenantId` — remove user from tenant (soft, sets `archivedAt`).

### Areas (admin+)

Process areas are hierarchical (optional `parentId`).

Rules:
1. Parent must be a non-archived area in the same tenant.
2. An area cannot be its own parent.
3. Archive is soft.

### Teams (admin+)

Rules:
1. Team leader must be an active tenant member.
2. Archive is soft.

### Tenant Management (super_admin only)

- Provision, update, archive tenants.
- Add/remove users from tenants.
- List all tenants (paginated).

[↑ Back to TOC](#table-of-contents)

---

## 10. Audit & Archive Policy

### Audit Log (`audit_log`)

- Written at application layer only.
- No `UPDATE` or `DELETE` ever targets `audit_log`.
- Indexed by: `(tenantId, entityType, entityId, changedAt)`, `(tenantId, changedBy, changedAt)`,
  `(tenantId, changedAt)`, `(tenantId, action, changedAt)`.

### Revoked Tokens (`revoked_tokens`)

- JWT denylist. Rows are never hard-deleted (archive-only).
- Unique constraint on `jti`.

### Archive Pattern

Every domain table includes:
```sql
archivedAt  TIMESTAMP  NULL
archivedBy  INT        NULL  REFERENCES users(id)
```

All list queries: `WHERE archivedAt IS NULL`.
All GET-by-ID queries: implicitly excluded from tenant list, returns 404 if archived.
Archive is a soft operation set by `PATCH /.../archive` or `DELETE /:id` endpoints.

[↑ Back to TOC](#table-of-contents)

---

## 11. UI Specification

### Theme

- **Dark only.** HTML `class="dark"` is forced; no light mode toggle.
- **Near-black background:** `hsl(0 0% 7%)`.
- **Card surface:** `hsl(0 0% 11%)`.
- **Primary accent:** `hsl(217 91% 60%)` (bright cyan/blue).
- **Destructive:** `hsl(0 72% 42%)` (red).
- **Border:** `hsl(0 0% 20%)`.
- **Muted text:** `hsl(0 0% 60%)` approx.
- Charts use dark tooltip background `#1a1a1a` with `#333` border.

### Brand

- Japanese kanji **改善** (large, white, bold) or **改** (collapsed state).
- "Kaizen" text label alongside.
- Sub-label: "Continuous Improvement Platform".

### Layout

- **Left sidebar** — 224px expanded, 56px icon-only collapsed.
- Sidebar collapse state persisted via `localStorage('kaizen-sidebar-collapsed')`.
- App shell: `flex-row`, sidebar left, `main` scroll region right (`overflow-y-auto p-6`).
- Nav group open/closed state persisted per group via `localStorage('kaizen-nav-group-{id}')`.

### Navigation Groups

| Group | Items |
|---|---|
| Overview | Dashboard, Stats |
| Work Items | Items, Actions |
| Analysis | RCA, Waste, A3 Reports |
| Events & Audits | Kaizen Events, 5S Audits |
| Performance | KPIs, Value Stream Maps |
| — | TPS Guide, Glossary, Profile |
| Admin | Users, Areas, Teams (+ Tenants for super_admin) |

Active link: `bg-primary/15 text-white border-l-2 border-primary`.
Inactive link: `hover:bg-white/10 border-l-2 border-transparent`.

### Page Pattern: List

1. `PageHeader` — title, description, optional breadcrumb, optional right-side action button.
2. Search input (max-w-sm, icon inset left).
3. `Card > CardContent p-0` wrapping a sortable `Table`.
4. Empty state component when no rows.
5. Loading: `"Loading…"` inline text. Error: `text-destructive` inline text.

### Page Pattern: Detail

1. `PageHeader` with breadcrumb and back link.
2. Stacked `Card` components per logical group (core fields, assignments, metadata, related records).
3. Status badge prominently displayed.
4. Audit history section at bottom.

### Page Pattern: Create/Edit

1. Max-width card form (max-w-2xl or similar).
2. Two-column responsive grid for field pairs.
3. Inline validation errors below fields using `text-destructive`.

### Badge Variants

| Variant | Style |
|---|---|
| default | primary background |
| secondary | muted background |
| destructive | red |
| outline | border only |
| success | `bg-green-600 text-white` |
| warning | `bg-amber-500 text-black` |

### Role Badge Colors

| Role | Background | Text |
|---|---|---|
| super_admin | purple-600/20 | purple-300 |
| admin | blue-600/20 | blue-300 |
| manager | amber-600/20 | amber-300 |
| contributor | green-600/20 | green-300 |
| viewer | zinc-600/20 | default |

### Table Conventions

- `border-b border-border/30` on rows.
- `hover:bg-accent/40` on data rows.
- Header: `h-9 text-xs font-medium`.
- Cell: `px-4 py-2.5 text-sm`.
- Overdue dates: `text-destructive`.
- Action buttons: ghost `h-7 px-2 text-xs` inline at row end.

### Timestamp Formatting

- Dates: `DD MMM YYYY` (e.g. `04 Apr 2026`).
- DateTimes: `DD MMM YYYY HH:mm`.
- Overdue: highlight in `text-destructive`.

### Fonts

- Inter (Google Fonts) for UI.
- Tailwind defaults for mono.

[↑ Back to TOC](#table-of-contents)

---

## 12. API Contract Conventions

### Base URL

All API routes are versioned implicitly under `/api/v1` (or as configured). Swagger UI served
at `/docs`; OpenAPI JSON at `/openapi.json`.

### Response Envelope

```json
{ "success": true, "data": <payload> }
{ "success": false, "error": { "code": "ERROR_CODE", "message": "Human message", "details": {} } }
```

### Standard HTTP Status Codes

| Status | Meaning |
|---|---|
| 200 | OK |
| 201 | Created |
| 400 | Bad request / validation |
| 401 | Unauthenticated |
| 403 | Forbidden (wrong role or tenant) |
| 404 | Not found (or belongs to another tenant) |
| 409 | Conflict (e.g. archived, duplicate slug) |
| 422 | Unprocessable (invalid FK reference) |
| 429 | Rate limit exceeded |

### Error Codes (selected)

| Code | Trigger |
|---|---|
| `INVALID_CREDENTIALS` | Login failure |
| `INVALID_ASSIGNEE` | Assignee not active tenant member |
| `INVALID_TEAM` | Team not in tenant |
| `INVALID_AREA` | Area not in tenant |
| `INVALID_CATEGORY` | Category not available for tenant |
| `INVALID_TRANSITION` | Status change not in allowed map |
| `STATUS_MISMATCH` | `fromStatusCode` does not match stored status |
| `ARCHIVED` | Cannot mutate an archived record |
| `CONFLICT` | Slug collision, duplicate membership |
| `NOT_FOUND` | Resource absent or cross-tenant |
| `FORBIDDEN` | Insufficient role |
| `SUPER_ADMIN_REQUIRED` | Tenant operation by non-super-admin |

[↑ Back to TOC](#table-of-contents)

---

© 2026 UncleJS — Licensed under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)
