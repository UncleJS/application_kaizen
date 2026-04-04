# Kaizen QA Assessment — Read-Only Posture Review
> Date: 2026-04-04 | Scope: apps/api · apps/web · packages/db

---

## Executive Summary

Overall posture is **moderate**. The integration test harness is real (hits a live DB in the container), auth and tenant isolation are implemented correctly in the middleware, and schema indexing is well-considered. However, several categories of risk exist: untested route surface area, brittle test-data coupling, missing unit tests for logic-heavy functions, and a pattern of `as unknown as` casts in the web layer that bypass TypeScript's safety net.

---

## P1 — Correctness Risks (fix before release)

### 1. JWT secret insecure default in production
**File:** `apps/api/src/services/auth.service.ts:9`
```
const JWT_SECRET_RAW = process.env.JWT_SECRET ?? 'change-me-in-production-minimum-32-chars!!'
```
There is no startup assertion that the secret has been replaced. If `JWT_SECRET` env var is missing at runtime the service boots normally with the weak default, signing tokens any attacker can replicate offline.

**Check:** `podman exec kaizen-api printenv JWT_SECRET` — must not be the default string.
**Fix:** Add a startup guard: `if (JWT_SECRET_RAW.startsWith('change-me')) throw new Error('JWT_SECRET not set')`

---

### 2. Stateless logout — no token revocation
**File:** `apps/api/src/routes/auth.ts` (inferred from test comment: "returns 200 (stateless)")
JWT logout is a client-side token delete only. A stolen/exfiltrated token remains valid for up to 8 hours (`JWT_EXPIRES_IN`). No blocklist/revocation exists.

**Check:** After `POST /auth/logout`, replay the old token to `GET /auth/me` — it will return 200.
**Risk Level:** High for multi-user SaaS.

---

### 3. Admin PATCH /users/:id — cross-tenant user mutation possible
**File:** `apps/api/src/routes/users.ts` PATCH /:id handler
The PATCH verifies that the *membership* record is in the caller's tenant ✓. However, `db.update(users).set(...).where(eq(users.id, params.id))` updates the **global users table** — `firstName`, `lastName`, `isActive` — without re-checking that the userId belongs only to this tenant. If user X is a member of two tenants, Tenant A admin can modify user X's global profile affecting Tenant B's view.

**Check:** Create a user in two tenants; as Tenant A admin, PATCH the user's firstName — verify Tenant B sees the change.

---

### 4. `areas-teams.ts` POST /areas uses `.execute() as any` to read `insertId`
**File:** `apps/api/src/routes/areas-teams.ts:28`
```ts
const [res] = await db.insert(processAreas).values({...}).execute() as any
const [row] = await db.select().from(processAreas).where(eq(processAreas.id, (res as any).insertId))
```
`insertId` is mysql2-specific. Drizzle's `.returning()` is the correct pattern. If the underlying driver changes or Drizzle upgrades this silently fails, returning the wrong row or crashing with undefined.

**Check:** Add an integration test for POST /areas and assert the returned `id > 0`.

---

### 5. Audit log not awaited in auth.service.ts (lastLoginAt update)
**File:** `apps/api/src/services/auth.service.ts`
```ts
db.update(users).set({ lastLoginAt: new Date() }).where(eq(users.id, user.id)).catch(console.error)
```
Fire-and-forget is acceptable for a non-critical field, but `catch(console.error)` means DB errors are silently swallowed with no alerting path. More importantly, `writeAudit` in route handlers IS awaited — but if `writeAudit` itself throws, no route handler has a try/catch wrapping the audit call. A DB hiccup on audit write will bubble as an unhandled 500.

**Check:** Temporarily break DB connectivity mid-request; confirm API returns a sensible error not a crash.

---

## P2 — Test Coverage Blind Spots

### 6. Zero tests for 4 production routes
The following routes have **no corresponding test file**:
| Route file | Entities |
|---|---|
| `routes/areas-teams.ts` | /areas, /teams |
| `routes/benefits.ts` | /benefits |
| `routes/lookups.ts` | /lkp/* (statuses, priorities, item types…) |
| `routes/audit-checklists.ts` | /audit-checklists/templates, /runs |

Lookups are foundational — every other test calls `/lkp/*` via the fixtures helper. A regression in lookups would silently break all fixture-based tests rather than fail explicitly.

---

### 7. API tests run exclusively as ADMIN — no VIEWER/MANAGER role tests
Every test file logs in as either `loginAsAdmin()` or `loginAsContributor()`. There are **no tests for**:
- VIEWER role (read-only, should be blocked from POST/PATCH/DELETE)
- MANAGER role (mid-tier, should create but not archive)
- Cross-tenant isolation: "Tenant A token cannot read Tenant B's /items/:id"

The `requireRole` and `requireTenant` middleware functions exist and look correct, but are only superficially validated in the tenants test.

---

### 8. API integration tests leave data in the DB (no teardown)
Test cleanup is embedded as the final `it()` in the happy-path chain (e.g., "DELETE /items/:id"). If any prior test in the chain fails, the delete step is **skipped** and test data accumulates. Re-runs on a long-running dev DB will produce stale records that pollute later test runs (non-deterministic pagination totals, duplicate-title failures, etc.).

**Fix:** Use `afterAll` hooks to archive/delete created IDs regardless of earlier test success/failure.

---

### 9. No unit tests anywhere
There are **zero unit test files** — all tests are integration tests hitting the live API. The following logic should have unit coverage:
- `lib/audit.ts:buildDiff` — pure function, easy to unit-test, many edge cases (null → value, value → null, nested objects, undefined fields)
- `middleware/auth.ts:requireRole` and `requireTenant` — pure functions with rank arithmetic
- `ITEM_STATUS_TRANSITIONS` logic in shared package

---

### 10. E2E suite missing coverage for 3 features
The Playwright suite has no spec for:
- **RCA** (`/rca` routes) — Root Cause Analysis exists in API tests but not E2E
- **A3** (`/a3` routes) — A3 problem-solving forms
- **Waste** (`/waste` routes)
- **Actions** (`/actions` routes)

These are core domain features. The e2e gap means UI regressions in forms, routing, or data display for these modules go undetected until manual QA.

---

## P3 — Maintainability Hotspots

### 11. `as unknown as` pattern repeated across 7 web pages
**Files:** 7 occurrences in `apps/web/src/app/(app)/`
```ts
const created = (result as unknown as { data: Record<string, unknown> })?.data
```
`api.ts` already defines `ApiResponse<T>` and `unwrapRecord()`. These casts exist because `useApi`/`mutate` returns `unknown`. Fix: make `mutate` generic (`mutate<ApiResponse<Item>>(body)`), eliminating the casts and catching mismatches at compile time.

---

### 12. Schema has no FK constraints in Drizzle definitions
**File:** `packages/db/src/schema/` (all files)
Foreign keys like `tenantId`, `userId`, `areaId`, `teamId` are declared as plain `int().notNull()` with no Drizzle `references()` clause. MySQL FK constraints are not enforced at the application layer either. This means:
- Orphaned records are silently possible (delete a team, items referencing it remain)
- Drizzle `generate` won't emit FK DDL — migrations lack referential integrity
- No cascade behavior on archive

**Check:** `SHOW CREATE TABLE items\G` in the DB — should show no FK constraints.

---

### 13. `packages/db` has no tests at all
The seed script and schema are entirely untested. A schema change that silently drops a column or renames a lookup code would not be caught until an API test fails with a vague DB error.

---

### 14. `fix_all_ts.py` script at repo root
**File:** `fix_all_ts.py` (root)
A Python script named "fix all TypeScript" sitting at the project root is a signal that TypeScript errors were patched programmatically rather than resolved. This suggests the codebase may have had a period of suppressed errors or forced type coercions.

**Check:** `git log --oneline fix_all_ts.py` to understand when and why it was introduced.

---

## Tooling Decisions Needed

### Decision 1 — Unit test runner
**Options:**
1. ✅ **Recommended:** `bun:test` unit tests co-located with source (e.g., `lib/audit.test.ts`) — zero new tooling, consistent with existing infra
2. Vitest with coverage reporter — richer HTML coverage reports, `--coverage` flag, useful if coverage gates are desired in CI
3. Keep integration-only — no unit tests added

### Decision 2 — Test data isolation strategy
**Options:**
1. ✅ **Recommended:** `afterAll` cleanup hooks archive created IDs (current soft-delete pattern supports this at no schema cost)
2. Per-test transaction rollback — requires DB-level test support, harder with Bun + mysql2
3. Dedicated test tenant seeded fresh per run — more isolated but slower and needs teardown automation

### Decision 3 — FK constraint enforcement
**Options:**
1. ✅ **Recommended:** Add `references()` to Drizzle schema, regenerate migrations with FK DDL — catches bad deletes at DB layer
2. Enforce referential integrity in application code only — already partially done via `requireTenant` checks
3. Leave as-is — acceptable if the app is the sole writer and tested thoroughly

### Decision 4 — Token revocation
**Options:**
1. ✅ **Recommended:** Redis/in-memory blocklist keyed by `jti` claim + `exp` TTL — minimal overhead, stateless logout becomes real
2. Short-lived tokens (e.g., 15 min) + refresh token rotation — more complex but industry standard
3. Accept stateless logout as acceptable for internal tooling context

---

## Definition of Done (for this codebase to be release-ready)

- [ ] JWT secret startup guard added and verified in container
- [ ] `afterAll` cleanup added to all integration test files
- [ ] Unit tests added for `buildDiff`, `requireRole`, `requireTenant`
- [ ] Tests for `/areas`, `/teams`, `/benefits`, `/lookups` routes added
- [ ] At least one cross-tenant isolation test (Tenant A token → Tenant B resource → 403/404)
- [ ] VIEWER and MANAGER role negative tests added
- [ ] `as unknown as` casts replaced with typed `mutate<T>` generics in web
- [ ] `fix_all_ts.py` reviewed and removed or documented
- [ ] `bun run lint` exits 0 in CI
- [ ] E2E specs added for RCA, A3, Waste, Actions

## Release Checklist

- [ ] `.env` not committed to git (`git log --all -- .env` returns nothing)
- [ ] `JWT_SECRET` confirmed non-default in prod container
- [ ] `bun test` (API) passes with zero skips on clean DB
- [ ] `playwright test` (E2E) passes on dev environment
- [ ] DB migrations applied (`db:migrate`) — verify `_journal.json` matches applied set
- [ ] Seed data idempotent on re-run (`db:seed` twice causes no errors)
- [ ] No open `TODO`/`FIXME`/`HACK` comments in routes/
- [ ] Container images build cleanly (`Containerfile.api`, `Containerfile.web`)

---
*Generated by QA review — read-only, no mutations performed.*
