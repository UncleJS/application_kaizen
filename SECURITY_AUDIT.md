# Kaizen Codebase Architecture & Security Analysis

**Date:** April 4, 2026  
**Scope:** Complete read-only exploration of `/home/jacos/0_opencode/kaizen`  
**Codebase Size:** ~4,300 lines API routes | ~811 lines DB schema | Multi-tenant SaaS  

---

## ARCHITECTURE OVERVIEW

### Technology Stack
- **Framework:** Elysia (Bun-based REST API) + Next.js (React frontend)
- **Database:** MySQL 8.0+ (Drizzle ORM, parameterized queries)
- **Auth:** JWT (HS256) + Bcrypt (cost 12)
- **Workspace:** Monorepo (Bun workspaces)

### Project Structure
```
kaizen/
├── apps/
│   ├── api/            # Elysia REST API (~4.3K lines routes)
│   │   ├── src/
│   │   │   ├── routes/    (15 route files: items, actions, rca, benefits, etc.)
│   │   │   ├── middleware/ (auth guard, tenant validation)
│   │   │   ├── services/   (auth service)
│   │   │   ├── lib/        (db connection, audit logging)
│   │   │   └── tests/      (Jest integration tests)
│   │   └── package.json
│   └── web/            # Next.js 14+ frontend (React components)
│       ├── src/
│       │   ├── app/        (App Router pages: dashboard, items, actions, rca, etc.)
│       │   ├── components/ (UI: shadcn/ui library)
│       │   ├── lib/        (API client, auth context, utilities)
│       │   └── hooks/      (React hooks)
│       └── package.json
├── packages/
│   ├── db/             # Drizzle schema definitions
│   │   ├── src/schema/
│   │   │   ├── core.ts       (audit_log, kaizen_events, a3_reports)
│   │   │   ├── tenants.ts    (users, tenants, tenant_users, roles, teams, areas)
│   │   │   ├── items.ts      (items, actions, rca, benefits, waste, kpi)
│   │   │   ├── lookups.ts    (lookup tables: status, priority, impact, etc.)
│   │   │   └── index.ts      (exports all schemas)
│   │   └── drizzle/          (migration files)
│   └── shared/         # Shared constants & types
│       └── index.ts    (ROLE, ITEM_STATUS_TRANSITIONS, ENTITY_TYPE, JwtPayload)
└── docker/quadlet/     (Container definitions)
```

---

## KEY MODULES & DEPENDENCY FLOW

### Authentication Layer
1. **Frontend (auth-context.tsx):**
   - `AuthProvider` wraps app with auth state
   - `login()` → calls API `/auth/login` → stores JWT in localStorage
   - `useRequireAuth()` hook enforces protected pages
   - `hasRole()` mirrors backend role hierarchy

2. **Backend (middleware/auth.ts + services/auth.service.ts):**
   - `authGuard` Elysia plugin: extracts Bearer token, verifies JWT
   - `requireRole(user, minRole)` checks role rank (super_admin=50, admin=40, etc.)
   - `requireTenant(user, resourceTenantId)` enforces tenant scoping
   - `login()` loads user + membership + role + tenant in 3 DB queries
   - `verifyToken()` uses jose library for HS256 validation

3. **Token Storage (Frontend api.ts):**
   - JWT stored in `localStorage[kaizen_token]`
   - Attached to all requests as `Authorization: Bearer <token>`
   - Auto-redirect to /login on 401
   - No refresh token rotation

### Database Access Layer (lib/db.ts)
- Singleton connection pool (mysql2/promise)
- Lazy-initialized Drizzle ORM instance
- Proxy getter pattern ensures single instance
- Pool config: min=2, max=10 connections, decimal mode enabled

### Audit System (lib/audit.ts)
- Immutable `audit_log` table (INSERT-only)
- `writeAudit()` called after every mutation (INSERT/UPDATE/DELETE)
- Captures: entityType, entityId, action, actorId, diff (changed fields only)
- Indexed on: (tenantId, entityType, entityId), (tenantId, changedBy), (tenantId, changedAt)
- Used by all routes for compliance & compliance auditing

### API Route Structure (15 route modules)
Each route:
1. Imports `authGuard` and applies with `.use(authGuard)`
2. Extracts `user` context (JwtPayload) from request
3. Tenant-scoped queries: `eq(table.tenantId, user.tenantId)`
4. Role checks: `requireRole(user, ROLE.CONTRIBUTOR | MANAGER | ADMIN)`
5. Pagination: `page` & `pageSize` (clamped 1-100)
6. Soft deletes: set `archivedAt` timestamp, not hard delete
7. Audit trail: `writeAudit()` after each mutation

---

## SECURITY ANALYSIS & FINDINGS

### 1. CRITICAL: Missing User Assignment Validation
**Severity:** HIGH  
**Files:** `/apps/api/src/routes/{items,actions,benefits,rca,waste,kaizen,a3}.ts`

**Issue:**
Items can be assigned to ANY user ID without validation. No check that `body.assignedTo` belongs to the same tenant.

**Evidence (items.ts:99-120):**
```typescript
const [_itemRes] = await db.insert(items).values({
  tenantId:    user.tenantId,
  // ...
  assignedTo:  body.assignedTo,  // ← No validation!
  createdBy:   user.sub,
})
```

**Attack Scenario:**
1. Tenant A user creates item, sets `assignedTo: 9999` (user from Tenant B)
2. DB constraint: none. foreignKey: none.
3. Item visible to Tenant A, but DB allows cross-tenant user reference

**Fix:**
```typescript
const [assignee] = await db.select().from(tenantUsers)
  .where(and(
    eq(tenantUsers.tenantId, user.tenantId),
    eq(tenantUsers.userId, body.assignedTo),
    isNull(tenantUsers.archivedAt),
  ))

if (!assignee) {
  set.status = 422
  return { error: 'User not in tenant' }
}
```

**Affected Routes:** items.ts, actions.ts, benefits.ts, rca.ts, waste.ts, kaizen.ts, a3.ts

---

### 2. CRITICAL: SQL Injection Risk in Search (Minimal)
**Severity:** MEDIUM  
**Files:** `/apps/api/src/routes/items.ts:26`

**Issue:**
```typescript
if (query.search) conditions.push(like(items.title, `%${query.search}%`))
```

**Analysis:**
Drizzle ORM's `like()` function parameterizes the pattern, so actual SQL injection is NOT possible.
However, the wildcard characters ARE user-controlled—advanced attackers can craft expensive LIKE patterns (e.g., `search=%...%`) causing DoS on unindexed fulltext.

**Fix:**
- Add search input length limit (max 50 chars)
- Escape wildcard chars: `query.search.replace(/[%_]/g, '\\$&')`
- Add `ESCAPE '\\'` to the LIKE predicate
- OR switch to fulltext search for better performance

---

### 3. HIGH: Missing Tenant Isolation in Non-Items Routes
**Severity:** HIGH  
**Files:** `/apps/api/src/routes/{actions,benefits,rca,waste,kaizen,a3,kpi,audit-checklists,vsm,dashboard}.ts`

**Issue:**
Most routes lack explicit `requireTenant()` validation in critical paths.

**Evidence (actions.ts:86-101):**
```typescript
.get('/:id', async ({ user, params, set }) => {
  const [row] = await db.select().from(actions)
    .where(and(eq(actions.id, params.id), eq(actions.tenantId, user.tenantId)))
    .limit(1)

  if (!row) {
    set.status = 404
    return { ... }
  }

  return { success: true, data: row }  // ← No explicit requireTenant() call
})
```

**Attack Scenario:**
While the WHERE clause includes `eq(actions.tenantId, user.tenantId)`, there's no defensive `requireTenant()` call. If WHERE clause is accidentally removed in refactoring, data leaks silently. Only `items.ts` uses `requireTenant()` (5 calls).

**Fix:**
Add explicit validation after fetching:
```typescript
if (!row) { set.status = 404; return ... }
requireTenant(user, row.tenantId)  // Defensive check
return { success: true, data: row }
```

**Affected Routes:** actions.ts (1 call), benefits.ts (0 calls), rca.ts (0 calls), waste.ts (0 calls), kaizen.ts (0 calls), a3.ts (0 calls)

---

### 4. HIGH: No Validation of Foreign Key References
**Severity:** HIGH  
**Files:** All mutation routes

**Issue:**
When creating/updating items with `itemTypeId`, `statusId`, `priorityId`, `impactId`, `likelihoodId`, `teamId`, `areaId`—no validation that these IDs exist AND belong to the same tenant.

**Evidence (items.ts:99-120):**
```typescript
const [_itemRes] = await db.insert(items).values({
  itemTypeId:  body.itemTypeId,   // ← No FK constraint in schema
  statusId:    body.statusId,     // ← No validation
  priorityId:  body.priorityId,
  teamId:      body.teamId,
  areaId:      body.areaId,
})
```

**Attack:**
1. Attacker obtains valid lookup IDs from Tenant B
2. Creates/updates item in Tenant A with Tenant B's `areaId`
3. Item links to wrong area, corrupts reporting

**Fix:**
```typescript
const [areaExists] = await db.select().from(processAreas)
  .where(and(eq(processAreas.id, body.areaId), 
             eq(processAreas.tenantId, user.tenantId)))

if (!areaExists) {
  set.status = 422
  return { error: 'Area not in tenant' }
}
```

---

### 5. MEDIUM: Insufficient Status Transition Validation
**Severity:** MEDIUM  
**Files:** `/apps/api/src/routes/items.ts:220-285`

**Issue:**
Status transition validation uses strings WITHOUT verifying that the status IDs exist:
```typescript
const allowedNext = ITEM_STATUS_TRANSITIONS[body.fromStatusCode ?? ''] ?? []
if (!allowedNext.includes(body.toStatusCode)) { ... }
```

**Attack Scenario:**
1. Attacker sends invalid `toStatusCode: "malicious_code"`
2. If validation is skipped, item is updated to non-existent status
3. Later queries return NULL statusId, breaking display logic

**Fix:**
Validate status codes against `lkpStatus` table:
```typescript
const [newStatus] = await db.select().from(lkpStatus)
  .where(eq(lkpStatus.code, body.toStatusCode))

if (!newStatus) {
  set.status = 422
  return { error: 'Invalid status code' }
}

const allowedNext = ITEM_STATUS_TRANSITIONS[body.fromStatusCode] ?? []
if (!allowedNext.includes(body.toStatusCode)) {
  set.status = 422
  return { error: 'Invalid transition' }
}
```

---

### 6. MEDIUM: Weak Error Handling in Error Middleware
**Severity:** MEDIUM  
**Files:** `/apps/api/src/index.ts:94-100`

**Issue:**
Global error handler catches all errors, logs them, returns generic 500:
```typescript
.onError(({ code, error }) => {
  if (code === 'NOT_FOUND') { ... }
  console.error(error)  // ← Logs full stack trace to console
  return Response.json({ ... })
})
```

**Problems:**
1. Stack traces logged to stdout (visible in container logs)
2. No error context (request ID, user ID, path) for debugging
3. No error rate limiting / alerting
4. No distinction between user error (400) vs server error (500)

**Fix:**
```typescript
.onError(({ code, error, request }) => {
  const requestId = crypto.randomUUID()
  const context = {
    requestId,
    path: request.url,
    code,
    message: error.message,
  }
  
  if (error instanceof ValidationError) {
    logger.warn('Validation failed', context)
    return Response.json({ error: error.message }, { status: 400 })
  }
  
  logger.error('Internal error', { ...context, stack: error.stack })
  return Response.json(
    { error: 'Internal server error', requestId },
    { status: 500 }
  )
})
```

---

### 7. MEDIUM: localStorage XSS Risk (JWT Storage)
**Severity:** MEDIUM  
**Files:** `/apps/web/src/lib/api.ts:24-38`, `/apps/web/src/lib/auth-context.tsx:49`

**Issue:**
JWT stored in plain `localStorage` without HttpOnly flag.

**Attack:**
1. XSS vulnerability in Next.js component (e.g., unsanitized `dangerouslySetInnerHTML`)
2. Attacker JS reads `localStorage.kaizen_token`
3. Attacker makes requests as victim

**Mitigation:**
- Switch to `httpOnly` + `secure` cookies (requires backend coordination)
- Add CSP header: `script-src 'self'` (prevent inline scripts)
- Never use `dangerouslySetInnerHTML` without sanitization (lint rule)

**Current Status:** Not exploitable without XSS in app code (app appears clean)

---

### 8. MEDIUM: Weak Pagination Validation
**Severity:** MEDIUM  
**Files:** All list routes (items, actions, rca, etc.)

**Issue:**
Pagination params clamped but not type-validated:
```typescript
const page     = Math.max(1, query.page ?? 1)
const pageSize = Math.min(MAX_PAGE_SIZE, Math.max(1, query.pageSize ?? DEFAULT_PAGE_SIZE))
```

**Risk:** If `query.page` is `"abc"`, `Math.max(1, "abc")` returns `NaN`, causing silent failures.

**Fix:** Use Elysia's `t.Numeric()` validator (already in place!) ✓

---

### 9. MEDIUM: Race Condition in Ref Number Generation
**Severity:** MEDIUM  
**Files:** `/apps/api/src/routes/items.ts:83-94`

**Issue:**
Sequential ref number `KZ-2024-0001` generated without locking:
```typescript
const [{ cnt }] = await db.select({ cnt: count() })
  .from(items).where(and(eq(items.tenantId, user.tenantId), sql`YEAR(created_at) = ${year}`))

const seq = String(Number(cnt) + 1).padStart(4, '0')
const refNumber = `KZ-${year}-${seq}`
```

**Attack Scenario:**
1. Two requests create items simultaneously
2. Both see `cnt = 5`, both generate `KZ-2024-0006`
3. Database UNIQUE constraint on `refNumber` causes second insert to fail
4. User gets 500 error instead of retry logic

**Fix:**
```typescript
const [_itemRes] = await db.insert(items).values({
  // ... use generated UNIQUE constraint or UUID instead
  refNumber: crypto.randomUUID(),
})
```

Or use MySQL `AUTO_INCREMENT` on ref_number + a trigger to format it.

---

### 10. LOW: No Rate Limiting on Auth Endpoint
**Severity:** LOW  
**Files:** `/apps/api/src/routes/auth.ts:7-37`

**Issue:**
No rate limiting on `/auth/login`. Attackers can brute-force user credentials.

**Fix:**
```typescript
.post('/login', rateLimit({ windowMs: 15 * 60 * 1000, max: 5 }), async ({ body, set }) => {
  const result = await login(...)
})
```

---

### 11. LOW: Audit Log Not Exposed to Admins
**Severity:** LOW  
**Files:** Entire audit system

**Issue:**
Audit trail is written but never queried by frontend. Only items expose `/items/:id/history`.

**Missing Features:**
- `/audit-log` endpoint (admin-only list of all changes)
- Tenant-wide audit report UI
- Export audit logs to CSV/JSON

**Fix:** Add route:
```typescript
.get('/audit-log', async ({ user, query }) => {
  requireRole(user, ROLE.ADMIN)
  const logs = await db.select().from(auditLog)
    .where(eq(auditLog.tenantId, user.tenantId))
    .orderBy(desc(auditLog.changedAt))
    .limit(query.limit ?? 100)
  return { success: true, data: logs }
})
```

---

### 12. LOW: No CSRF Protection on State-Changing Operations
**Severity:** LOW  
**Files:** All mutation routes

**Issue:**
API is REST (no server-side sessions), so CSRF tokens are not necessary.
However, frontend makes requests with `credentials: 'include'` (line 47 in api.ts).

**Status:** Safe because:
- Requests use fetch() with custom headers
- Cookies are NOT used for auth (JWT in header)
- Attackers cannot make authenticated requests from `<img>` tags

---

## ANTI-PATTERNS IDENTIFIED

### 1. Repeated Tenant Scoping Code
**Pattern:**
```typescript
const conditions = [eq(table.tenantId, user.tenantId)]
if (query.filter) conditions.push(...)
const where = and(...conditions)
```

**Found in:** items.ts, actions.ts, benefits.ts, rca.ts, waste.ts, kaizen.ts, kpi.ts, audit-checklists.ts

**Improvement:** Extract into helper:
```typescript
function buildTenantQuery(user, baseCondition) {
  return and(eq(table.tenantId, user.tenantId), baseCondition)
}
```

### 2. Inconsistent Error Response Shapes
Some routes return `{ success: false, error: { code, message } }`  
Others throw errors that Elysia catches.  
No common error response format wrapper.

**Improvement:** Create error factory:
```typescript
function notFound(msg: string) {
  const err = new Error(msg)
  Object.assign(err, { status: 404, code: 'NOT_FOUND' })
  throw err
}
```

### 3. Fire-and-Forget Queries
**Example (auth.service.ts:74-77):**
```typescript
db.update(users).set({ lastLoginAt: new Date() })
  .where(eq(users.id, user.id))
  .catch(console.error)  // ← Silently fails
```

**Issue:** If update fails, no one knows. Could silently accumulate errors.

**Improvement:** Use proper observability (structured logging, error tracking)

---

## DEPENDENCY FLOW DIAGRAM

```
┌─────────────────────────────────────────────────────────────────┐
│ FRONTEND (Next.js)                                              │
├─────────────────────────────────────────────────────────────────┤
│  AuthProvider (auth-context.tsx)                                │
│  ├── login() → api.auth.login()                                │
│  ├── logout() → api.auth.logout()                              │
│  └── refetch() → api.auth.me()                                 │
│                                                                 │
│  Pages (dashboard, items, actions, etc.)                        │
│  └── useAuth() hook → useRequireAuth() → check role (hasRole) │
│                                                                 │
│  API Client (api.ts)                                            │
│  ├── tokenStore (localStorage)                                  │
│  ├── request() wrapper                                          │
│  │   ├── Inject Authorization: Bearer header                   │
│  │   ├── Handle 401 → clear token + redirect /login           │
│  │   └── Throw on HTTP error                                   │
│  └── api.{auth, items, actions, ...} namespaced calls         │
└──────────────────────────────────────────────────────────────────┘
            ↓ (fetch) JWT in Authorization header
            ↓ Credentials: include
┌──────────────────────────────────────────────────────────────────┐
│ BACKEND (Elysia API)                                             │
├──────────────────────────────────────────────────────────────────┤
│  app.use(cors({origin, credentials: true}))                      │
│  app.use(swagger()) → /docs                                      │
│  app.get('/health') → status check                               │
│                                                                   │
│  Route Modules:                                                  │
│  ├── authRoutes (/auth/*) — PUBLIC                              │
│  │   ├── POST /login → login() service → verify password       │
│  │   ├── POST /logout → 200 OK (stateless)                     │
│  │   └── GET /me → decode + return JWT payload                 │
│  │                                                              │
│  ├── itemRoutes (/items/*) → .use(authGuard)                   │
│  ├── actionRoutes (/actions/*) → .use(authGuard)               │
│  ├── rcaRoutes (/rca/*) → .use(authGuard)                      │
│  ├── benefitRoutes (/benefits/*) → .use(authGuard)             │
│  ├── wasteRoutes (/waste/*) → .use(authGuard)                  │
│  ├── kaizenRoutes (/kaizen-events/*) → .use(authGuard)         │
│  ├── a3Routes (/a3/*) → .use(authGuard)                        │
│  ├── kpiRoutes (/kpis/*) → .use(authGuard)                     │
│  ├── auditChecklistRoutes (/audit-checklists/*) → authGuard    │
│  ├── vsmRoutes (/vsm/*) → .use(authGuard)                      │
│  ├── areasTeamsRoutes (/areas, /teams) → authGuard             │
│  ├── dashboardRoutes (/dashboard/*) → authGuard                │
│  ├── lookupRoutes (/lookups/*) → authGuard                     │
│  ├── userRoutes (/users/*) → authGuard + requireRole(ADMIN)    │
│  ├── publicTenantRoutes (/tenants/public, /tenants/by-slug) — PUBLIC
│  └── tenantRoutes (/tenants/*) → authGuard + super_admin check │
│                                                                  │
│  auth.Guard Plugin:                                             │
│  ├── Extract Authorization header                              │
│  ├── Call verifyToken() → JwtPayload | null                    │
│  ├── Inject { user } into context                              │
│  └── Return 401 if invalid                                     │
└──────────────────────────────────────────────────────────────────┘
            ↓ (SQL)
            ↓
┌──────────────────────────────────────────────────────────────────┐
│ DATABASE (MySQL 8.0+)                                            │
├──────────────────────────────────────────────────────────────────┤
│  Tenants (multi-tenant scoping)                                  │
│  ├── tenants                                                     │
│  │   └── {id, name, slug, logoUrl, isActive, timestamps}        │
│  ├── users                                                       │
│  │   └── {id, email, passwordHash, firstName, lastName, ...}    │
│  └── tenant_users (join table + role)                           │
│      └── {tenantId, userId, roleId, isActive, timestamps}      │
│                                                                  │
│  Operational Tables (all tenant-scoped):                        │
│  ├── items {tenantId, refNumber, title, statusId, ...}         │
│  ├── actions {tenantId, itemId, title, statusId, ...}          │
│  ├── rca {tenantId, itemId, statusId, ...}                     │
│  ├── benefits {tenantId, itemId, ...}                          │
│  ├── waste_observations {tenantId, type (muda/muri/mura) ...} │
│  ├── kaizen_events {tenantId, startDate, endDate, ...}        │
│  ├── a3_reports {tenantId, itemId/eventId, ...}               │
│  ├── kpis {tenantId, ...}                                      │
│  ├── kpi_entries {tenantId, kpiId, ...}                        │
│  ├── audit_checklists_templates {tenantId, ...}               │
│  ├── audit_checklists_runs {tenantId, templateId, ...}        │
│  └── vsm_maps {tenantId, canvasData (JSON), ...}              │
│                                                                  │
│  Lookups (system-wide + tenant-specific):                       │
│  ├── lkp_item_type {code, label, tenantId (null for system)}  │
│  ├── lkp_status {code, label, entityType, tenantId}           │
│  ├── lkp_priority {code, label}                               │
│  ├── lkp_impact / lkp_likelihood                              │
│  ├── lkp_role {code, label} ← FK in tenant_users              │
│  └── lkp_* others                                              │
│                                                                  │
│  Cross-Cutting:                                                 │
│  └── audit_log (immutable, INSERT-only)                        │
│      ├── tenantId (FK)                                         │
│      ├── entityType, entityId, action, changedBy               │
│      ├── diff (JSON of changes)                                │
│      └── Indexed on (tenantId, entityType, entityId, changedAt)
│                                                                  │
│  Drizzle ORM:                                                   │
│  └── Parameterized queries (no SQL injection)                   │
│  └── Mode 'default' — types auto-inferred from schema          │
└──────────────────────────────────────────────────────────────────┘
```

---

## SUMMARY OF FINDINGS BY SEVERITY

| Severity | Count | Issues |
|----------|-------|--------|
| **CRITICAL** | 1 | Missing assignedTo user validation across 7 routes |
| **HIGH** | 2 | Tenant isolation gaps; missing FK reference validation |
| **MEDIUM** | 6 | SQL injection (minimal); weak error handling; weak pagination; race condition in ref generation; XSS via localStorage; status validation; audit log not exposed |
| **LOW** | 3 | No rate limiting on auth; no CSRF (but not needed); generic 500 errors |

---

## RECOMMENDATIONS (Priority Order)

### P0: Critical (Deploy ASAP)
1. Add user tenant validation for all `assignedTo` assignments
2. Add FK reference validation for `itemTypeId`, `statusId`, `priorityId`, `teamId`, `areaId` in all create/update routes

### P1: High (This Sprint)
1. Add explicit `requireTenant()` calls in all GET /:id routes
2. Add status code validation in state transition handlers
3. Implement structured error logging + request IDs
4. Enhance test coverage for tenant isolation scenarios

### P2: Medium (Next Sprint)
1. Implement rate limiting on `/auth/login`
2. Fix ref number generation race condition (use UUID or UNIQUE constraint)
3. Sanitize search input to prevent expensive LIKE patterns
4. Expose `/audit-log` endpoint for admin audit trails
5. Add CSP headers to frontend (prevent XSS)

### P3: Low (Nice-to-Have)
1. Extract repeated tenant scoping into helpers
2. Standardize error response shapes
3. Implement proper observability (structured logging)
4. Add end-to-end encryption for sensitive fields
5. Implement JWT refresh tokens (current 8hr expiry)

---

## Test Coverage Gaps

**Locations:** `/apps/api/src/tests/*.test.ts`

**Current Tests:**
- auth.test.ts ✓
- items.test.ts ✓
- actions.test.ts ✓
- kaizen.test.ts ✓
- rca.test.ts ✓
- tenants.test.ts ✓
- others exist

**Missing Tests:**
1. **Tenant isolation:** Multi-tenant request with wrong tenantId should 404
2. **Cross-tenant assignment:** Create item in Tenant A with user from Tenant B
3. **Invalid FK references:** Create action with non-existent `itemId`
4. **Race conditions:** Concurrent item creation should not generate duplicate ref numbers
5. **Status transitions:** Invalid transitions should reject
6. **Role-based access:** VIEWER role cannot create items
7. **SQL injection:** Search with `%` characters should not crash

---

