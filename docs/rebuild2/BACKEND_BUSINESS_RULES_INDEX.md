# Kaizen Backend Business Rules — Quick Index

[![License: CC BY-SA 4.0](https://img.shields.io/badge/License-CC%20BY--SA%204.0-lightgrey.svg)](../../LICENSE.md) [![Status: Historical](https://img.shields.io/badge/Status-Historical-lightgrey)](../../README.md) [![API: Elysia + Bun](https://img.shields.io/badge/API-Elysia%20%2B%20Bun-f6c90e?logo=bun)](https://elysiajs.com/) [![DB: MariaDB](https://img.shields.io/badge/DB-MariaDB%20%2B%20Drizzle-003545?logo=mariadb)](https://mariadb.org/)

> **Historical document.** This is a planning/reference snapshot and may describe superseded architecture (for example Next.js, or earlier session and auth details). The current system is described in the [README](../../README.md) and the code.


**Full Specification:** See `/BACKEND_BUSINESS_RULES.md`

---

## Table of Contents

- [Quick Navigation](#quick-navigation)
  - [Security & Access Control](#security--access-control)
  - [Data Validation & Creation](#data-validation--creation)
  - [Audit & Compliance](#audit--compliance)
  - [Entity-Specific Rules](#entity-specific-rules)
  - [User & Tenant Management](#user--tenant-management)
  - [Lookups & Reference Data](#lookups--reference-data)
  - [Audit Checklists](#audit-checklists)
- [File References Quick Map](#file-references-quick-map)
- [Test Coverage](#test-coverage)
- [Key Enforcement Points](#key-enforcement-points)

---

## Quick Navigation

### Security & Access Control
- **Authentication:** Login, JWT, logout, token revocation — Section 1.1
- **Role-Based Access Control (RBAC):** Role hierarchy, endpoint guards — Section 1.2
- **Tenant Isolation:** Tenant scoping, boundary enforcement — Section 2

### Data Validation & Creation
- **Entity Creation Rules:** Common validations, field requirements by entity — Section 3
- **Status Transitions:** Allowed transitions per entity type — Section 4
- **Soft Delete & Archiving:** How deletion works — Section 7

### Audit & Compliance
- **Audit Logging:** Immutable audit trail, diff tracking — Section 5
- **Pagination & Listing:** Defaults, limits, response formats — Section 6
- **Error Responses:** Error codes and HTTP statuses — Section 9

### Entity-Specific Rules

**Items**
- Creation: `POST /items` requires title, itemTypeId, statusId, assignedTo
- Reference number: `KZ-YYYY-NNNN` per tenant
- Status transitions: draft → submitted → under_review → accepted → in_progress → verified → closed
- Validation: assignee (active member), itemType, status, category (optional), priority, impact, likelihood, team, area
- See: Section 3.2, Section 4.1

**Actions**
- Creation: `POST /actions` requires title, statusId, assignedTo
- Status transitions: not_started → in_progress → blocked/complete/cancelled
- Validation: assignee (active member), itemId (optional), team (optional)
- Overdue filtering: `GET /actions?overdue=true`
- See: Section 3.2, Section 4.2

**RCA Records**
- Creation: `POST /rca` requires itemId, name (3-160 chars), problemStatement (10+), methodId, statusId, assignedTo
- Status transitions: draft → in_review → approved → closed
- Includes 5-Why analysis and fishbone contributors
- See: Section 3.2, Section 4.3

**A3 Reports**
- Creation: `POST /a3` requires title (3+), statusId, assignedTo
- Optional sections: background, goal, root cause, countermeasures, implementation, results, follow-up
- Linked to items and kaizen events
- See: Section 3.2

**Kaizen Events**
- Creation: `POST /kaizen-events` requires title (3+), statusId, assignedTo
- Item linking: `POST /kaizen-events/:id/items` with itemIds array
- Can span date range (startDate, endDate)
- See: Section 3.2, Section 10.2

**Benefits, Waste, VSM, KPIs**
- See Section 3.2 for creation rules
- All require assignee (active member), optional area/team
- Benefits track baseline, target, actual values
- Waste categorized by type (muda, muri, mura) — Section 8.2
- VSM maps store canvas as nodes/edges JSON
- KPIs track metrics with direction (higher_better, lower_better)

### User & Tenant Management
- **User Invitations:** `POST /users` (admin+), creates or adds to tenant — Section 10.1
- **User Removal:** `DELETE /users/:id/tenants/:tenantId` — Section 10.1
- **Tenant Provisioning:** `POST /tenants` (super_admin only) — Section 10.1
- **Active Membership Check:** `isActiveTenantMember()` used in all POST endpoints

### Lookups & Reference Data
- **Authenticated Lookups:** users, areas, teams (tenant-scoped) — Section 10.3
- **Global Lookups:** item-types, priorities, waste-types, benefit-types, rca-methods, vsm-states, s-pillars — Section 10.3

### Audit Checklists
- **Template Management:** `POST/PATCH/GET/DELETE /audit-checklists/templates` — Section 10.4
- **Template Items:** Array of questions with sPillarId, guidance, maxScore
- **Audit Runs:** Create from template, backfill items, score responses — Section 10.4

[↑ Back to TOC](#table-of-contents)

---

## File References Quick Map

| Topic | Primary Files |
|-------|--------|
| Routes | `apps/api/src/routes/*.ts` (items, actions, a3, rca, kaizen, benefits, waste, vsm, kpi, auth, users, tenants, audit-checklists, lookups) |
| Auth & Guards | `apps/api/src/middleware/auth.ts`, `apps/api/src/routes/auth.ts` |
| Validation | `apps/api/src/lib/tenant-validation.ts` |
| Audit Logging | `apps/api/src/lib/audit.ts` |
| Constants | `packages/shared/src/index.ts` (statuses, roles, transitions, entity types, THREE_M) |
| Tests | `apps/api/src/tests/*.test.ts` (20 test suites) |

[↑ Back to TOC](#table-of-contents)

---

## Test Coverage

**Authentication & Authorization:**
- `auth.test.ts` — Login, logout, rate limiting
- `auth-guards.test.ts` — Role and tenant guards
- `role-access.test.ts` — Viewer/Manager/Admin permissions
- `tenant-isolation.test.ts` — Cross-tenant access blocked
- `security-hardening.test.ts` — Invalid assignee, search escaping

**Entity CRUD & Business Logic:**
- `items.test.ts`, `actions.test.ts`, `kaizen.test.ts`, `a3.test.ts`, `rca.test.ts`
- `benefits.test.ts`, `waste.test.ts`, `vsm.test.ts`, `kpis.test.ts`, `audit.test.ts`
- `areas-teams.test.ts`, `lookups.test.ts`, `dashboard.test.ts`

**Data Integrity:**
- `tenants.test.ts` — Tenant creation, super_admin enforcement
- `build-diff.test.ts` — Audit diff building

[↑ Back to TOC](#table-of-contents)

---

## Key Enforcement Points

1. **All endpoints require Bearer token** (except /tenants/public, /tenants/by-slug/:slug)
2. **All data filtered by tenantId** (except super_admin)
3. **All POST require appropriate role minimum** (CONTRIBUTOR for most, ADMIN for user/tenant ops)
4. **All assignee/team/area references validated** against active tenant members/resources
5. **All status transitions validated** against allowed transitions map
6. **All mutations logged** to immutable audit_log table
7. **All deletions soft** (via archivedAt timestamp)
8. **All updates forbidden on archived** records (409 response)
9. **Search input sanitized** (50 char limit, SQL wildcards escaped)
10. **Rate limiting enforced** on login (8 attempts per 15 min per IP+email+tenant)

---

Generated from read-only exploration of backend codebase.
See `/BACKEND_BUSINESS_RULES.md` for complete specification.

[↑ Back to TOC](#table-of-contents)

---

© 2026 UncleJS — Licensed under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)
