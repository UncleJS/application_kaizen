# Kaizen Backend — Business Rules & Enforcement Specification

[![License: CC BY-SA 4.0](https://img.shields.io/badge/License-CC%20BY--SA%204.0-lightgrey.svg)](../../LICENSE.md) [![Status: Historical](https://img.shields.io/badge/Status-Historical-lightgrey)](../../README.md) [![API: Elysia + Bun](https://img.shields.io/badge/API-Elysia%20%2B%20Bun-f6c90e?logo=bun)](https://elysiajs.com/) [![DB: MariaDB](https://img.shields.io/badge/DB-MariaDB%20%2B%20Drizzle-003545?logo=mariadb)](https://mariadb.org/)

> **Historical document.** This is a planning/reference snapshot and may describe superseded architecture (for example Next.js, or earlier session and auth details). The current system is described in the [README](../../README.md) and the code.


**Generated from read-only exploration of:**
- `/home/jacos/0_opencode/kaizen/apps/api/src/routes/*.ts` (route handlers)
- `/home/jacos/0_opencode/kaizen/apps/api/src/tests/*.test.ts` (test specifications)
- `/home/jacos/0_opencode/kaizen/apps/api/src/middleware/auth.ts` (auth guards)
- `/home/jacos/0_opencode/kaizen/apps/api/src/lib/tenant-validation.ts` (validation rules)
- `/home/jacos/0_opencode/kaizen/packages/shared/src/index.ts` (shared constants)

---

## Table of Contents

- [1. AUTHENTICATION & AUTHORIZATION](#1-authentication--authorization)
  - [1.1 Authentication (Auth Module)](#11-authentication-auth-module)
  - [1.2 Role-Based Access Control (RBAC)](#12-role-based-access-control-rbac)
- [2. TENANT ISOLATION](#2-tenant-isolation)
  - [2.1 Tenant Scoping](#21-tenant-scoping)
  - [2.2 Tenant Isolation Test Cases](#22-tenant-isolation-test-cases)
- [3. ENTITY CREATION & VALIDATION](#3-entity-creation--validation)
  - [3.1 Common Creation Validations](#31-common-creation-validations)
  - [3.2 Entity-Specific Creation Rules](#32-entity-specific-creation-rules)
- [4. STATUS TRANSITIONS](#4-status-transitions)
  - [4.1 Item Status Transitions](#41-item-status-transitions)
  - [4.2 Action Status Transitions](#42-action-status-transitions)
  - [4.3 RCA Status Transitions](#43-rca-status-transitions)
- [5. AUDIT LOGGING](#5-audit-logging)
  - [5.1 Immutable Audit Trail](#51-immutable-audit-trail)
- [6. DATA PAGINATION & LISTING](#6-data-pagination--listing)
  - [6.1 Pagination Constants](#61-pagination-constants)
  - [6.2 Pagination Implementation](#62-pagination-implementation)
  - [6.3 Listing Endpoints with Pagination](#63-listing-endpoints-with-pagination)
- [7. SOFT DELETE & ARCHIVING](#7-soft-delete--archiving)
  - [7.1 Soft Delete Pattern](#71-soft-delete-pattern)
- [8. ENTITY TYPE & CONSTANTS](#8-entity-type--constants)
  - [8.1 Entity Types (for audit_log.entity_type)](#81-entity-types-for-audit_logentity_type)
  - [8.2 Three M Waste Categories](#82-three-m-waste-categories)
- [9. RESPONSE FORMATS & ERROR HANDLING](#9-response-formats--error-handling)
  - [9.1 Standard Response Shapes](#91-standard-response-shapes)
  - [9.2 Common Error Codes](#92-common-error-codes)
- [10. SPECIAL BUSINESS LOGIC](#10-special-business-logic)
  - [10.1 User Management](#101-user-management)
  - [10.2 Kaizen Event Item Linking](#102-kaizen-event-item-linking)
  - [10.3 Lookups / Reference Data](#103-lookups--reference-data)
  - [10.4 Audit Checklist Templates & Runs](#104-audit-checklist-templates--runs)
- [11. TESTING & VALIDATION](#11-testing--validation)
  - [11.1 Test Helper Fixtures](#111-test-helper-fixtures)
  - [11.2 Test Helpers](#112-test-helpers)
  - [11.3 Auth Test Helpers](#113-auth-test-helpers)
  - [11.4 Test Suites](#114-test-suites)
- [12. SUMMARY TABLE: MODULE ENFORCEMENT](#12-summary-table-module-enforcement)

---

## 1. AUTHENTICATION & AUTHORIZATION

### 1.1 Authentication (Auth Module)
**File Reference:** `apps/api/src/routes/auth.ts`, `apps/api/src/services/auth.service.ts`

#### Login (`POST /auth/login`)
- **Required Fields:** `email`, `password`, `tenantId` (all required)
- **Password Validation:** Minimum 8 characters
- **Rate Limiting:** 
  - Max 8 failed login attempts per 15-minute rolling window
  - Rate limit key: `IP|email|tenantId` (IP from `x-forwarded-for` or `x-real-ip`)
  - Returns 429 when rate limit exceeded
  - Rate limit cleared on successful login
- **Success Response:** Returns signed JWT token with payload
- **Failure Response:** Returns 401 with `INVALID_CREDENTIALS` (no user/tenant/password distinction for security)
- **Tenant Validation:** User must be active member of specified tenant to login

#### JWT Token Structure
**File Reference:** `packages/shared/src/index.ts`
- **Payload Fields:**
  - `sub` (number) — user ID
  - `jti` (string) — token ID for revocation
  - `email` (string)
  - `tenantId` (number)
  - `tenantName` (string)
  - `roleCode` (string) — current user role
  - `firstName`, `lastName` (strings)
  - `isSuperAdmin` (boolean)
  - `iat`, `exp` (timestamps)
- **Expiration:** Configurable via `JWT_EXPIRES_IN_SECONDS` env (default: 28800 seconds / 8 hours)
- **Revocation:** Tokens can be revoked by `jti` via POST `/auth/logout`

#### Logout (`POST /auth/logout`)
- **Mechanism:** Revokes JWT by adding `jti` to denylist
- **Effect:** Token immediately becomes invalid for all requests
- **Returns:** 200 with success message

#### Token Validation
**File Reference:** `apps/api/src/middleware/auth.ts`
- All endpoints (except public routes) require `Authorization: Bearer <token>` header
- Missing/malformed header returns 401
- Invalid or expired token returns 401
- Revoked token (jti in denylist) returns 401

#### Current User Endpoint (`GET /auth/me`)
- Returns decoded JWT payload for authenticated user
- Requires valid Bearer token
- Does NOT require any specific role

### 1.2 Role-Based Access Control (RBAC)
**File Reference:** `apps/api/src/middleware/auth.ts`, `packages/shared/src/index.ts`

#### Role Hierarchy
```
super_admin (rank 50) — global administrator
  ↓
admin (rank 40) — tenant administrator
  ↓
manager (rank 30) — team lead / coordinator
  ↓
contributor (rank 20) — create/update items and records
  ↓
viewer (rank 10) — read-only access
```

#### Role-Based Endpoint Guards
**File Reference:** `apps/api/src/middleware/auth.ts`

- **`requireRole(user, minRole)`** — enforces minimum role rank
  - Compares `user.roleCode` rank against required `minRole` rank
  - Throws 403 if user's rank is below required threshold
  - **Ranked check:** `ROLE_RANK[userRole] >= ROLE_RANK[minRole]`

#### Role-Based Permissions by Endpoint

**Super Admin Only:**
- `GET /tenants` — list all tenants (paginated)
- `GET /tenants/:id` — read tenant details
- `POST /tenants` — provision new tenant
- `PATCH /tenants/:id` — update tenant
- `DELETE /tenants/:id` — archive tenant
- User management endpoints

**Admin+ (Admin and above):**
- `GET /users` — list users in current tenant
- `POST /users` — invite/create user in tenant
- `GET /users/:id` — view user details
- `PATCH /users/:id` — update user role/status
- `POST /users/:id/tenants` — add existing user to tenant
- `DELETE /users/:id/tenants/:tenantId` — remove user from tenant

**Contributor+ (Contributor and above):**
- `POST /items` — create items
- `POST /actions` — create actions
- `POST /a3` — create A3 reports
- `POST /rca` — create RCA records
- `POST /kaizen-events` — create kaizen events
- `POST /benefits` — create benefits
- `POST /waste` — create waste observations
- `POST /vsm` — create VSM maps
- `POST /kpis` — create KPIs
- `PATCH /items/:id` — update items
- `PATCH /actions/:id` — update actions
- `DELETE /items/:id` — archive items

**Viewer+** (all authenticated users):
- `GET /items` — list items
- `GET /items/:id` — read item
- `GET /actions` — list actions
- `GET /kaizen-events` — list kaizen events
- `GET /benefits` — list benefits
- `GET /waste` — list waste
- `GET /vsm` — list VSM maps
- `GET /kpis` — list KPIs
- All read operations

#### Role Enforcement Examples

**Test:** `apps/api/src/tests/role-access.test.ts`
- Viewer cannot create items (POST returns 403)
- Manager can create items but cannot create tenants (POST /tenants returns 403)
- Manager can delete items created by managers

[↑ Back to TOC](#table-of-contents)

---

## 2. TENANT ISOLATION

### 2.1 Tenant Scoping
**File Reference:** `apps/api/src/lib/tenant-validation.ts`, `apps/api/src/middleware/auth.ts`

#### Tenant Boundary Enforcement
- **Super Admin Bypass:** `ROLE.SUPER_ADMIN` bypasses tenant checks (can access any tenant's data)
- **Regular Users:** All data access scoped to `user.tenantId`
- **Guard Function:** `requireTenant(user, resourceTenantId)` 
  - If user is not super admin AND `user.tenantId !== resourceTenantId`, throws 403
  - All GET/PATCH/DELETE operations call this guard

#### Tenant Membership Validation
**File Reference:** `apps/api/src/lib/tenant-validation.ts`

**`isActiveTenantMember(tenantId, userId)` validation:**
- Checks `tenantUsers` table for:
  - `tenantId` matches
  - `userId` matches
  - `isActive = true`
  - `archivedAt IS NULL` (not archived)
- Returns `boolean`
- **Usage:** All POST endpoints that reference another user (assignedTo, createdBy) must validate target user is active member of current tenant

#### Tenant Data Isolation
- All list queries filter: `WHERE tenantId = user.tenantId`
- All GET/:id queries filter: `WHERE id = :id AND tenantId = user.tenantId`
- Returns 404 if resource not found OR belongs to different tenant (indistinguishable to user)
- All PATCH/:id queries filter: `WHERE id = :id AND tenantId = user.tenantId`

### 2.2 Tenant Isolation Test Cases
**File Reference:** `apps/api/src/tests/tenant-isolation.test.ts`

**Test Scenario:**
1. Create Tenant A (admin user in it)
2. Create Tenant B (admin user added as admin)
3. Create Item in Tenant A
4. Login as Tenant B admin
5. Attempt to GET `/items/:itemId` (Tenant A's item)
6. **Result:** 403 or 404 (resource belongs to different tenant)

**Enforcement:** Tenant B token cannot read Tenant A's items

[↑ Back to TOC](#table-of-contents)

---

## 3. ENTITY CREATION & VALIDATION

### 3.1 Common Creation Validations
**File Reference:** `apps/api/src/routes/items.ts`, `apps/api/src/routes/actions.ts`, etc.

#### Assignee Validation
- **Rule:** Assignee must be active member of current tenant
- **Validation:** `isActiveTenantMember(tenantId, assignedToUserId)`
- **Failure:** 422 with `INVALID_ASSIGNEE`
- **Applied To:** Items, Actions, RCA, A3 Reports, Kaizen Events, Benefits, Waste, VSM, KPIs

#### Team Validation
- **Rule:** If `teamId` provided, team must belong to current tenant
- **Validation:** `isTenantTeam(tenantId, teamId)`
- **Failure:** 422 with `INVALID_TEAM`
- **Applied To:** Items, Actions, Kaizen Events, KPIs

#### Area Validation
- **Rule:** If `areaId` provided, area must belong to current tenant
- **Validation:** `isTenantArea(tenantId, areaId)`
- **Failure:** 422 with `INVALID_AREA`
- **Applied To:** Items, Actions, Kaizen Events, Waste, VSM, KPIs

#### Category Validation
- **Rule:** If `categoryId` provided, category must be active AND (tenant-specific OR global)
- **Validation:** `isCategoryIdForTenant(categoryId, tenantId)`
- **Failure:** 422 with `INVALID_CATEGORY`
- **Applied To:** Items
- **Logic:** `isActive = true AND (tenantId IS NULL OR tenantId = requestTenantId)`

#### Item Type Validation
- **Rule:** Item type must exist and be active
- **Validation:** `isItemTypeId(itemTypeId)`
- **Failure:** 422 with `INVALID_ITEM_TYPE`
- **Applied To:** Items

#### Status Validation
- **Rule:** Status must exist and be active for entity type
- **Validation:** `isItemStatusId(statusId)` (checks `entityType = 'item'`)
- **Failure:** 422 with `INVALID_STATUS`
- **Applied To:** Items, Actions, Kaizen Events, Waste, Audit Runs

#### Priority Validation
- **Rule:** Priority must exist and be active
- **Validation:** `isPriorityId(priorityId)`
- **Failure:** 422 with `INVALID_PRIORITY`
- **Applied To:** Items, Actions

#### Impact/Likelihood Validation (RCA)
- **Rule:** Values must exist and be active
- **Validations:** `isImpactId(impactId)`, `isLikelihoodId(likelihoodId)`
- **Failure:** 422 with `INVALID_IMPACT` or `INVALID_LIKELIHOOD`
- **Applied To:** Items

#### Search Input Sanitization
- **Rule:** Search strings limited to 50 characters max, SQL wildcards escaped
- **Implementation:** `query.search.slice(0, 50).replace(/[\\%_]/g, '\\$&')`
- **Applied To:** Items GET query (`search` parameter)
- **Test:** `apps/api/src/tests/security-hardening.test.ts`

### 3.2 Entity-Specific Creation Rules

#### Items
**File Reference:** `apps/api/src/routes/items.ts`

- **Required Fields:** `title`, `itemTypeId`, `statusId`, `assignedTo`
- **Optional Fields:** `categoryId`, `priorityId`, `impactId`, `likelihoodId`, `teamId`, `areaId`
- **Reference Number Generation:** Sequential `KZ-YYYY-NNNN` per tenant
  - Query count of items created in current year for tenant
  - Increment and assign as `refNumber`
- **Min Role:** CONTRIBUTOR
- **Response:** 201 with created item

#### Actions
**File Reference:** `apps/api/src/routes/actions.ts`

- **Required Fields:** `title`, `statusId`, `assignedTo`
- **Optional Fields:** `itemId`, `rcaId`, `description`, `priorityId`, `teamId`, `dueDate`
- **Date Format:** ISO 8601 string (e.g., "2024-01-15")
- **Min Role:** CONTRIBUTOR
- **Response:** 201 with created action

#### RCA Records
**File Reference:** `apps/api/src/routes/rca.ts`

- **Required Fields:** `itemId`, `name` (3-160 chars), `problemStatement` (10+ chars), `methodId`, `statusId`, `assignedTo`
- **Optional Fields:** `notes`
- **Min Role:** CONTRIBUTOR
- **Response:** 201 with created RCA

#### A3 Reports
**File Reference:** `apps/api/src/routes/a3.ts`

- **Required Fields:** `title` (3+ chars), `statusId`, `assignedTo`
- **Optional Fields:** `itemId`, `eventId`, `background`, `currentState`, `goal`, `rootCauseSummary`, `countermeasures`, `implementationPlan`, `results`, `followUp`
- **Min Role:** CONTRIBUTOR
- **Response:** 201 with created A3 report

#### Kaizen Events
**File Reference:** `apps/api/src/routes/kaizen.ts`

- **Required Fields:** `title` (3+ chars), `statusId`, `assignedTo`
- **Optional Fields:** `description`, `areaId`, `teamId`, `startDate`, `endDate`
- **Date Format:** ISO 8601 string
- **Min Role:** CONTRIBUTOR
- **Response:** 201 with created event

#### Benefits
**File Reference:** `apps/api/src/routes/benefits.ts`

- **Required Fields:** `benefitTypeId`, `assignedTo`
- **Optional Fields:** `itemId`, `description`, `unit`, `baselineValue`, `targetValue`, `actualValue`, `measurementDate`
- **Min Role:** CONTRIBUTOR
- **Response:** 201 with created benefit

#### Waste Observations
**File Reference:** `apps/api/src/routes/waste.ts`

- **Required Fields:** `wasteTypeId`, `statusId`, `assignedTo`
- **Optional Fields:** `areaId`, `description`, `linkedItemId`, `observedAt`
- **Default:** `observedAt` defaults to current timestamp if not provided
- **Min Role:** CONTRIBUTOR
- **Response:** 201 with created waste observation

#### VSM Maps
**File Reference:** `apps/api/src/routes/vsm.ts`

- **Required Fields:** `name` (3+ chars), `stateId`, `assignedTo`
- **Optional Fields:** `description`, `areaId`
- **Min Role:** CONTRIBUTOR
- **Response:** 201 with created VSM map

#### KPIs
**File Reference:** `apps/api/src/routes/kpi.ts`

- **Required Fields:** `name`, `assignedTo`
- **Optional Fields:** `description`, `unit`, `targetValue`, `baselineValue`, `direction`, `areaId`, `teamId`
- **Direction Default:** `'higher_better'` if not specified
- **Min Role:** CONTRIBUTOR
- **Response:** 201 with created KPI

[↑ Back to TOC](#table-of-contents)

---

## 4. STATUS TRANSITIONS

### 4.1 Item Status Transitions
**File Reference:** `packages/shared/src/index.ts`

#### Allowed Transitions Map
```
draft        → [submitted, rejected]
submitted    → [under_review, rejected, on_hold]
under_review → [accepted, rejected, on_hold]
accepted     → [in_progress, on_hold, rejected]
in_progress  → [verified, on_hold]
verified     → [closed, in_progress]
closed       → [] (terminal state)
rejected     → [submitted, closed]
on_hold      → [submitted, in_progress, rejected]
```

#### Status Transition Endpoint
**File Reference:** `apps/api/src/routes/items.ts`

- **Route:** `PATCH /items/:id/status`
- **Required Fields:** `toStatusId`, `fromStatusCode`, `toStatusCode`, `note` (optional)
- **Validation:** 
  - Verify current status matches `fromStatusCode`
  - Verify transition is allowed via `ITEM_STATUS_TRANSITIONS[fromCode]`
  - Contains `toStatusCode`
- **Failure Modes:**
  - Current status doesn't match `fromStatusCode` → 409 CONFLICT
  - Transition not allowed → 409 CONFLICT
  - Min Role: CONTRIBUTOR
- **Audit:** Records `STATUS_CHANGE` action with diff containing status transition
- **Response:** 200 with updated item

### 4.2 Action Status Transitions
**File Reference:** `packages/shared/src/index.ts`

#### Allowed Transitions Map
```
not_started → [in_progress, cancelled]
in_progress → [blocked, complete, cancelled]
blocked     → [in_progress, cancelled]
complete    → [] (terminal state)
cancelled   → [] (terminal state)
```

#### Usage
- Enforced when updating action status via `PATCH /actions/:id/status`
- Same validation pattern as items

### 4.3 RCA Status Transitions
**File Reference:** `packages/shared/src/index.ts`

#### Status Codes
```
draft     → [in_review]
in_review → [approved, closed]
approved  → [closed]
closed    → [] (terminal state)
```

[↑ Back to TOC](#table-of-contents)

---

## 5. AUDIT LOGGING

### 5.1 Immutable Audit Trail
**File Reference:** `apps/api/src/lib/audit.ts`, `packages/shared/src/index.ts`

#### Audit Log Schema
- **Table:** `audit_log` (immutable — INSERT only, no UPDATE/DELETE)
- **Columns:**
  - `tenantId` (number) — tenant scoping
  - `entityType` (string) — from `ENTITY_TYPE` constants
  - `entityId` (number) — ID of changed entity
  - `action` (string) — from `AUDIT_ACTION` constants
  - `changedBy` (number) — user ID who made change
  - `diff` (JSON) — only changed fields as `{ fieldName: [oldValue, newValue] }`
  - `createdAt` (timestamp) — auto-set
  - `meta` (JSON, optional) — free-form context (IP, reason, etc.)

#### Audit Action Types
```
INSERT       — entity created
UPDATE       — entity fields changed
DELETE       — entity archived/soft-deleted
STATUS_CHANGE — status field transitioned
RESTORE      — archived entity restored
ASSIGN       — entity reassigned to different user
```

#### Audit Write Function
**File Reference:** `apps/api/src/lib/audit.ts`

```typescript
writeAudit({
  tenantId,      // required
  entityType,    // required (from ENTITY_TYPE)
  entityId,      // required
  action,        // required (from AUDIT_ACTION)
  actorId,       // required (user.sub)
  diff,          // optional (from buildDiff)
  meta,          // optional (custom context)
})
```

#### Diff Building
**File Reference:** `apps/api/src/lib/audit.ts`

```typescript
buildDiff(before: Record, after: Record) → { field: [oldValue, newValue] }
// Only includes fields that actually changed
// Undefined values in update are skipped
```

#### Audit Coverage
- **On Create:** `INSERT` action, diff omitted (all fields new)
- **On Update:** `UPDATE` action, diff contains only changed fields
- **On Delete/Archive:** `DELETE` action
- **On Status Change:** `STATUS_CHANGE` action
- **Applied To:** Items, Actions, RCA, A3, Kaizen Events, Benefits, Waste, VSM, KPIs, Audit Runs, Tenants

#### Audit Query Endpoint
**File Reference:** `apps/api/src/routes/items.ts` (example for items)

- **Route:** `GET /items/:id/history`
- **Response:** Array of audit log entries for entity
- **Pagination:** Not paginated (all records returned)
- **Response:** 200 with array of `{ id, action, changedBy, diff, createdAt, ... }`

[↑ Back to TOC](#table-of-contents)

---

## 6. DATA PAGINATION & LISTING

### 6.1 Pagination Constants
**File Reference:** `packages/shared/src/index.ts`

- **Default Page Size:** 25 (if not specified)
- **Max Page Size:** 100 (enforced ceiling)
- **Minimum Page Size:** 1

### 6.2 Pagination Implementation
**File Reference:** `apps/api/src/routes/items.ts` (example)

```typescript
const page     = Math.max(1, query.page ?? 1)
const pageSize = Math.min(MAX_PAGE_SIZE, Math.max(1, query.pageSize ?? DEFAULT_PAGE_SIZE))
const offset   = (page - 1) * pageSize
```

**Query Pattern:**
```sql
SELECT * FROM table WHERE conditions LIMIT pageSize OFFSET offset
SELECT COUNT(*) FROM table WHERE conditions
```

**Response Format:**
```json
{
  "success": true,
  "data": [...],
  "pagination": {
    "page": 1,
    "pageSize": 25,
    "total": 156,
    "totalPages": 7
  }
}
```

### 6.3 Listing Endpoints with Pagination
- `GET /items` (filters: statusId, itemTypeId, assignedTo, teamId, areaId, priorityId, search)
- `GET /actions` (filters: itemId, statusId, assignedTo, overdue)
- `GET /kaizen-events` (filters: statusId, assignedTo, areaId)
- `GET /a3` (filters: statusId, assignedTo, itemId, eventId)
- `GET /rca` (filters: itemId)
- `GET /benefits` (filters: itemId)
- `GET /waste` (filters: wasteTypeId, areaId, assignedTo, statusId)
- `GET /kpis` (NO pagination — returns all; filters: areaId, teamId)
- `GET /vsm` (NO pagination — returns all)

[↑ Back to TOC](#table-of-contents)

---

## 7. SOFT DELETE & ARCHIVING

### 7.1 Soft Delete Pattern
**File Reference:** All route PATCH and DELETE endpoints

#### Archive Mechanism
- Records are never hard-deleted
- `archivedAt` timestamp is set to current datetime on DELETE
- GET endpoints filter out archived records: `WHERE archivedAt IS NULL`
- Archived records are still readable if explicitly queried (resource boundary still checked)

#### Archive Endpoints
- `DELETE /items/:id`
- `DELETE /actions/:id`
- `DELETE /a3/:id`
- `DELETE /rca/:id`
- `DELETE /kaizen-events/:id`
- `DELETE /benefits/:id`
- `DELETE /waste/:id`
- `DELETE /vsm/:id`
- `DELETE /kpis/:id`
- `DELETE /audit-checklists/templates/:id`
- `DELETE /audit-checklists/runs/:id`

#### Prevent Updates to Archived Records
- All PATCH operations check: `if (existing.archivedAt) return 409 ARCHIVED`
- Returns: `{ success: false, error: { code: 'ARCHIVED', message: '...' } }`

[↑ Back to TOC](#table-of-contents)

---

## 8. ENTITY TYPE & CONSTANTS

### 8.1 Entity Types (for audit_log.entity_type)
**File Reference:** `packages/shared/src/index.ts`

```
ENTITY_TYPE = {
  ITEM:                'item',
  ACTION:              'action',
  RCA:                 'rca',
  BENEFIT:             'benefit',
  WASTE_OBSERVATION:   'waste_observation',
  KAIZEN_EVENT:        'kaizen_event',
  A3_REPORT:           'a3_report',
  KPI:                 'kpi',
  KPI_ENTRY:           'kpi_entry',
  AUDIT_RUN:           'audit_run',
  VSM_MAP:             'vsm_map',
  TENANT:              'tenant',
  USER:                'user',
}
```

### 8.2 Three M Waste Categories
**File Reference:** `packages/shared/src/index.ts`

```
THREE_M = {
  MUDA:  'muda',   // non-value-add work
  MURI:  'muri',   // overburden / stretching
  MURA:  'mura',   // unevenness / inconsistency
}
```

[↑ Back to TOC](#table-of-contents)

---

## 9. RESPONSE FORMATS & ERROR HANDLING

### 9.1 Standard Response Shapes
**File Reference:** `packages/shared/src/index.ts`

#### Success Response
```json
{
  "success": true,
  "data": {...}
}
```

#### Success with Pagination
```json
{
  "success": true,
  "data": [...],
  "pagination": {
    "page": 1,
    "pageSize": 25,
    "total": 100,
    "totalPages": 4
  }
}
```

#### Error Response
```json
{
  "success": false,
  "error": {
    "code": "ERROR_CODE",
    "message": "Human-readable message",
    "details": {...}  // optional
  }
}
```

### 9.2 Common Error Codes

| Code | HTTP Status | Meaning |
|------|-------------|---------|
| `UNAUTHORIZED` | 401 | Missing/invalid token |
| `FORBIDDEN` | 403 | User lacks permission / resource belongs to different tenant |
| `NOT_FOUND` | 404 | Resource not found (indistinguishable from access denied) |
| `INVALID_CREDENTIALS` | 401 | Login failed (no detail on which field) |
| `RATE_LIMITED` | 429 | Too many login attempts |
| `CONFLICT` | 409 | Duplicate slug / invalid state transition / archived entity |
| `INVALID_ASSIGNEE` | 422 | Assignee not active member of tenant |
| `INVALID_TEAM` | 422 | Team not found in tenant |
| `INVALID_AREA` | 422 | Area not found in tenant |
| `INVALID_CATEGORY` | 422 | Category not available in tenant |
| `INVALID_STATUS` | 422 | Status not found or wrong entity type |
| `INVALID_ITEM_TYPE` | 422 | Item type not found |
| `INVALID_PRIORITY` | 422 | Priority not found |
| `INVALID_IMPACT` | 422 | Impact not found |
| `INVALID_LIKELIHOOD` | 422 | Likelihood not found |
| `ARCHIVED` | 409 | Cannot update archived record |
| `ALREADY_MEMBER` | 409 | User already member of tenant |

[↑ Back to TOC](#table-of-contents)

---

## 10. SPECIAL BUSINESS LOGIC

### 10.1 User Management

#### Tenant User Membership
**File Reference:** `apps/api/src/routes/users.ts`

- Users can belong to multiple tenants with different roles per tenant
- Membership tracked in `tenantUsers` junction table with `isActive` flag
- On create: New email → create `users` record + `tenantUsers` record
- On create: Existing email → add `tenantUsers` record only
- Role is per-tenant (user can be admin in one, contributor in another)

#### User Invitations
**File Reference:** `apps/api/src/routes/users.ts`

- **Route:** `POST /users`
- **Min Role:** ADMIN
- **Required Fields:** `email`, `firstName`, `lastName`, `password` (8+ chars), `roleCode`
- **Validation:**
  - Role code must exist in `lkpRole`
  - If email already used:
    - Return 409 if already member of this tenant
    - Otherwise add to tenant with new role
  - If new user: Create account with bcrypt hashed password (cost 12)
- **Response:** 201 with `{ userId, message? }`

#### Removing Users from Tenant
**File Reference:** `apps/api/src/routes/users.ts`

- **Route:** `DELETE /users/:id/tenants/:tenantId`
- **Min Role:** ADMIN
- **Effect:** Archives user membership (sets `archivedAt`)
- **Result:** User can no longer login to that tenant (membership is archived)

### 10.2 Kaizen Event Item Linking
**File Reference:** `apps/api/src/routes/kaizen.ts`

- **Route:** `POST /kaizen-events/:id/items`
- **Body:** `{ itemIds: number[] }`
- **Effect:** Creates entries in `kaizenEventItems` linking items to event
- **Validation:** All items must belong to current tenant
- **Response:** 200 or 201 with success

#### Unlinking Items
- **Route:** `DELETE /kaizen-events/:id/items/:itemId`
- **Effect:** Deletes link from `kaizenEventItems`
- **Response:** 200 with success

#### Fetching Linked Items
- **Route:** `GET /kaizen-events/:id`
- **Response:** Event object with nested `linkedItems` array

### 10.3 Lookups / Reference Data

#### Lookup Endpoints (Read-Only, No Auth Required for Some)
**File Reference:** `apps/api/src/routes/lookups.ts`

**Authenticated Lookups:**
- `GET /lookups/users` (users in current tenant)
- `GET /lookups/areas` (areas in current tenant)
- `GET /lookups/teams` (teams in current tenant)
- `GET /lookups/statuses?entityType=item|action|rca` (tenant-scoped or global)

**Global Lookups:**
- `GET /lookups/item-types`
- `GET /lookups/priorities`
- `GET /lookups/impact`
- `GET /lookups/likelihood`
- `GET /lookups/waste-types`
- `GET /lookups/benefit-types`
- `GET /lookups/rca-methods`
- `GET /lookups/vsm-map-states`
- `GET /lookups/s-pillars` (5S pillars)

### 10.4 Audit Checklist Templates & Runs
**File Reference:** `apps/api/src/routes/audit-checklists.ts`

#### Templates
- **Create:** `POST /audit-checklists/templates`
- **Read:** `GET /audit-checklists/templates`, `GET /audit-checklists/templates/:id`
- **Update:** `PATCH /audit-checklists/templates/:id` (metadata or items array)
- **Delete:** `DELETE /audit-checklists/templates/:id` (archive)

#### Template Items
- Templates contain array of `items` (checklist questions)
- Each item has `sPillarId`, `question`, `guidance`, `maxScore`
- Update via PATCH with `{ items: [...] }` replaces entire array

#### Runs
- **Create:** `POST /audit-checklists/runs` from template
- **Backfill:** `POST /audit-checklists/runs/:id/backfill-items` (idempotent — inserts only missing)
- **Update:** `PATCH /audit-checklists/runs/:id` (metadata)
- **Score:** `PUT /audit-checklists/runs/:id/items/:itemId/score` (record response)

[↑ Back to TOC](#table-of-contents)

---

## 11. TESTING & VALIDATION

### 11.1 Test Helper Fixtures
**File Reference:** `apps/api/src/tests/helpers/fixtures.ts`

- **Purpose:** Avoid hardcoding database IDs; fetch from live API
- **Caching:** Single-run cache (reset with `resetFixtures()`)
- **Contents:**
  - Status IDs (draft, submitted, closed)
  - Priority IDs (high, medium)
  - Item Type ID
  - Waste Type, RCA Method, Benefit Type IDs
  - Assigned user ID from tenant
  - Tenant ID from env

### 11.2 Test Helpers
**File Reference:** `apps/api/src/tests/helpers/client.ts`

- `apiGet(path, token?)` → response with status, body
- `apiPost(path, payload, token?)` → response
- `apiPatch(path, payload, token?)` → response
- `apiPut(path, payload, token?)` → response
- `apiDelete(path, token?)` → response

### 11.3 Auth Test Helpers
**File Reference:** `apps/api/src/tests/helpers/auth.ts`

- `loginAsAdmin()` → token
- `loginAsManager()` → token
- `loginAsViewer()` → token
- `loginAsContributor()` → token
- `TEST_ADMIN_EMAIL`, `TEST_ADMIN_PASSWORD`, `TEST_TENANT_ID` (env-based)

### 11.4 Test Suites

| Test File | Focus |
|-----------|-------|
| `auth.test.ts` | Login, logout, /auth/me, rate limiting, invalid creds |
| `auth-guards.test.ts` | requireRole, requireTenant functions |
| `role-access.test.ts` | Viewer read-only, Manager create, Admin tenant restrictions |
| `tenant-isolation.test.ts` | Cross-tenant data access blocked |
| `security-hardening.test.ts` | Invalid assignee validation, search sanitization |
| `items.test.ts` | CRUD, status transitions, history |
| `actions.test.ts` | CRUD, due dates, priority |
| `kaizen.test.ts` | CRUD, item linking |
| `a3.test.ts` | CRUD, sections (background, goal, etc.) |
| `rca.test.ts` | CRUD, whys, contributors |
| `benefits.test.ts` | CRUD, values, units |
| `waste.test.ts` | CRUD, waste types, areas |
| `vsm.test.ts` | CRUD, canvas JSON storage |
| `kpis.test.ts` | CRUD, entries, tracking |
| `audit.test.ts` | Template CRUD, run creation, scoring |
| `tenants.test.ts` | Super-admin access, contributor forbidden |
| `areas-teams.test.ts` | CRUD, tenant scoping |
| `lookups.test.ts` | Fetch reference data |
| `dashboard.test.ts` | KPI summaries, item counts |
| `build-diff.test.ts` | Audit diff building |

[↑ Back to TOC](#table-of-contents)

---

## 12. SUMMARY TABLE: MODULE ENFORCEMENT

| Module | File | Key Rule | Enforcement |
|--------|------|----------|--------------|
| **Auth** | `auth.ts` | Login: max 8 attempts per 15min per IP+email+tenant | Rate limit map, 429 response |
| **Auth** | `auth.ts` | Logout revokes JWT by jti | Denylist check in verifyToken |
| **Auth** | `middleware/auth.ts` | All endpoints require Bearer token | authGuard derive, 401 response |
| **RBAC** | `middleware/auth.ts` | Role hierarchy: rank-based | requireRole(user, minRole) check |
| **Tenant** | `tenant-validation.ts` | Active member check | isActiveTenantMember query |
| **Tenant** | `middleware/auth.ts` | Super admin bypasses tenant check | isSuperAdmin override in requireTenant |
| **Tenant** | All routes | Data filtered by tenantId | WHERE tenantId = user.tenantId |
| **Tenant** | All routes | 404 or 403 on cross-tenant access | Tenant boundary guard |
| **Validation** | All POST routes | Assignee must be active tenant member | INVALID_ASSIGNEE 422 |
| **Validation** | All POST routes | Team/Area must belong to tenant | INVALID_TEAM/AREA 422 |
| **Validation** | All POST routes | Status must exist for entity type | INVALID_STATUS 422 |
| **Status Xition** | items.ts | Only allowed transitions permitted | Check ITEM_STATUS_TRANSITIONS map |
| **Status Xition** | actions.ts | Only allowed transitions permitted | Check ACTION_STATUS_TRANSITIONS map |
| **Audit** | audit.ts | Immutable insert-only log | DB enforces; never DELETE audit rows |
| **Audit** | audit.ts | All mutations logged | writeAudit called on insert/update/delete |
| **Archive** | All DELETE routes | Soft delete via archivedAt | Set archivedAt = now() |
| **Archive** | All PATCH routes | Prevent update to archived | Check archivedAt, return 409 |
| **Pagination** | All list GET routes | Max 100 items per page | Math.min(MAX_PAGE_SIZE, pageSize) |
| **Search** | items.ts GET / | SQL wildcard escaping | replace(/[\\%_]/g, '\\$&') |
| **Tenant Mgmt** | tenants.ts | Create/read/update only super_admin | assertSuperAdmin guard |
| **User Mgmt** | users.ts | User management only admin+ | requireRole(user, ROLE.ADMIN) |
| **User Mgmt** | users.ts | Create or add existing user | Check email exists, conditional insert |

---

**End of Specification**

[↑ Back to TOC](#table-of-contents)

---

© 2026 UncleJS — Licensed under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)
