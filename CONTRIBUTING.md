# Contributing to Kaizen

Kaizen is a full-stack, multi-tenant TPS/Lean continuous improvement platform. Contributions are welcome — please open an issue first to discuss significant changes before submitting a pull request.

---

## Architecture Overview

Monorepo structure with three main packages:

```
kaizen/
  apps/
    web/          # Vite 6 + React 19 + React Router 7 SPA (port 14850 dev, 14853 prod)
    api/          # Elysia (Bun) backend (port 14851 dev, 14854 prod)
  packages/
    db/           # Drizzle schema, migrations, seed — MariaDB
    shared/       # Types and constants shared between web + api
  docs/           # Exportable MDX guide content (10 sections + glossary)
  scripts/        # install.sh (setup), teardown.sh (full cleanup), seed scripts
  container/        # Containerfiles (Containerfile.dev, Containerfile.api, Containerfile.web)
  .quadlet/         # Podman Quadlet systemd unit files
```

**Tech decisions:**

- **Bun** as runtime and package manager throughout
- **Vite 6 + React 19 + React Router 7** for the frontend SPA — no server components, client-side data fetching via `apps/web/src/lib/api.ts`
- **Elysia** for the API (spec-first, OpenAPI at `/docs` via Swagger UI)
- **Drizzle ORM** for type-safe SQL (MariaDB dialect)
- **Archive-only lifecycle** — no hard deletes; all tables have `archived_at nullable` and records are soft-archived only
- **Immutable audit_log** — every record mutation is logged with before/after values, user, timestamp, and tenant
- **Rootless Podman + systemd Quadlet** for deployment — no Docker, no docker-compose
- **Multi-tenancy** — every data table has a `tenant_id` column; all queries must be scoped

---

## Dev Container Commands

All project commands run inside containers — never directly on the host OS.

```bash
# Build and restart the dev container after any source change
podman build -f container/Containerfile.dev -t localhost/kaizen-dev:latest . && podman restart kaizen-dev

# Run database migrations
podman exec kaizen-dev bun run db:migrate

# Run database seed (lookup tables)
podman exec kaizen-dev bun run db:seed

# Run tests (inside container)
podman exec kaizen-dev bun test

# Open Swagger UI
http://localhost:14851/docs

# phpMyAdmin is masked unless install was run with --with-pma
# http://localhost:14855
```

---

## Database / Schema Conventions

- All tables use `snake_case`
- Primary keys: `id` (`BIGINT UNSIGNED AUTO_INCREMENT`)
- Every tenant-scoped table has `tenant_id BIGINT UNSIGNED NOT NULL`
- **UTC datetime columns must end with `_UTC`** — e.g. `created_at_UTC`, `updated_at_UTC`, `archived_at_UTC`, `due_date_UTC`, `last_login_at_UTC`. The Drizzle JS property name (`createdAt`, `updatedAt`, …) stays camelCase; only the `timestamp('…')` argument carries the `_UTC` suffix.
- Timestamps: `created_at_UTC` and `updated_at_UTC` (`TIMESTAMP`, server default `CURRENT_TIMESTAMP`)
- Archive: `archived_at_UTC TIMESTAMP NULL` — records are never deleted, only archived
- Lookup tables are prefixed `lkp_` and have `code VARCHAR`, `label VARCHAR`, `sort_order INT`
- Foreign keys are defined in the schema; always cascade on tenant delete

### Archive-only exceptions

- The archive-only rule applies to every domain entity: every "delete" in route code is an `UPDATE … SET archived_at_UTC = NOW(), archived_by = <user>` (and every read filters `archived_at_UTC IS NULL`).
- **Documented exception: `vsm_nodes` and `vsm_edges`.** `PUT /vsm/:id/canvas` (`apps/api/src/routes/vsm.ts:228-229`) replaces the full set of nodes and edges on every React Flow autosave, often dozens of times per editing session. Soft-archive here would balloon the tables and add no audit value the parent `vsm_maps` history doesn't already cover. The parent `vsm_maps` row still soft-archives correctly; its child geometry is treated as transient state. If you find another collection that fits this profile (high-frequency canonical replacement, no per-row audit need), document it here before introducing a new hard delete.

### Edit pages

- Edit pages under `apps/web/src/app/(app)/**/edit/page.tsx` share a "fetch entity → seed form state → submit" pattern. Use `useFormFromQuery(entity, toForm)` from `apps/web/src/hooks/use-form-from-query.ts` to remove the `useState` + `useEffect` boilerplate; see `apps/web/src/app/(app)/items/[id]/edit/page.tsx` for the canonical example.
- A larger `useEditEntity` hook that also abstracts lookup fetching is intentionally deferred — React's rules-of-hooks would force every page to pre-declare its lookup list, which is more constraint than the boilerplate it would save.

### Error codes

- All `error.code` values returned from API routes come from `ERROR_CODE` in `packages/shared/src/index.ts`. The frontend can switch on these codes without parsing human-readable messages, and the central enum prevents drift between routes.
- When a route needs a new code, add it to `ERROR_CODE` first, then use the constant at the call site. Do not introduce ad-hoc string literals for new errors.
- `apps/api/src/routes/auth.ts` shows the pattern; the remaining routes still use literal strings, which is wire-compatible but will be migrated to the enum as routes are touched.

### Maintenance jobs

- **`scripts/cleanup-auth-tables.ts`** — soft-archives long-stale rows from `revoked_tokens` (expired > 7 days ago) and `auth_attempts` (window > 1 day old). Both tables are archive-only, so the script never hard-deletes; it just sets `archived_at_UTC`. Run periodically:
  ```sh
  podman exec kaizen-api bun run scripts/cleanup-auth-tables.ts
  ```
  No systemd timer is shipped; add one (or a cron line) per deployment. A daily run is sufficient.

### Migrations

- Migrations live in `packages/db/drizzle/` and are listed in `meta/_journal.json` (committed).
- **No `DELETE FROM` in migrations** — use `UPDATE … SET is_active = FALSE` or set `archived_at_UTC` instead. Hard deletes violate the archive-only lifecycle.
- **When you add a migration file, update the journal in the same commit.** The simplest way is to run `sh scripts/rebuild-journal.sh` — it scans `packages/db/drizzle/[0-9]*.sql`, preserves existing `when` timestamps, and appends any missing entries. `scripts/install.sh` calls it before `podman build` as a safety net, but committing the journal up-front is the source of truth.
- Migrations are hand-written; the repo only tracks the `0000_snapshot.json` baseline. Running `bun run db:generate` after a schema edit may emit a stale diff and should be reviewed (and usually discarded in favour of a hand-written ALTER) before committing.

---

## API Route Conventions

- Routes are grouped by domain under `apps/api/src/routes/`
- Each route file registers its routes on an Elysia plugin
- All authenticated routes use the `authGuard` middleware from `apps/api/src/middleware/auth.ts`
- Route handlers follow: validate input → check permissions → query DB → return typed response
- All responses are typed via Elysia's `t` schema (TypeBox)
- OpenAPI descriptions are added to every route using `.describe()` or `detail:`

---

## Adding a New Module

1. **DB schema** — add table(s) to `packages/db/src/schema/`. Follow existing naming conventions. Run `bun run db:migrate` inside the container.
2. **Shared types** — if the module needs types used by both web and API, add to `packages/shared/src/index.ts`.
3. **API route** — create `apps/api/src/routes/<module>.ts`. Export an Elysia plugin. Add `authGuard` to all routes. Register the plugin in `apps/api/src/index.ts`.
4. **Frontend page** — create under `apps/web/src/app/(app)/<module>/`. Add a route entry in `apps/web/src/router.tsx`. Add client-side data fetching via the typed helpers in `apps/web/src/lib/api.ts`. Add to the nav in `apps/web/src/components/layout/sidebar.tsx`.
5. **Lookup data** — if the module needs new lookup types, add seed entries to `packages/db/src/seed/`.
6. **Rebuild dev container** — `podman build -f container/Containerfile.dev -t localhost/kaizen-dev:latest . && podman restart kaizen-dev`
7. **Test** — write tests under `apps/api/src/routes/__tests__/` for API routes.

---

## Coding Conventions

- **TypeScript strict mode** everywhere
- **No `any`** — use `unknown` + type guard if the type is genuinely unknown
- **No hard deletes** — always archive via `archived_at_UTC = NOW()`
- **Always scope by `tenant_id`** — never query without tenant context
- **Error handling** — return structured error responses, not plain strings
- **Imports** — use path aliases (`@/` for web, relative imports for packages)
- **Formatting** — Prettier (configured at repo root); run before committing

---

## Guide / Docs Conventions

Guide content lives in two places:

- `docs/*.mdx` — exportable MDX, licensed CC BY-SA 4.0
- `apps/web/src/app/guide/page.tsx` — rendered web UI

**Both must be kept in sync.**

- MDX files follow the frontmatter pattern in existing files (`title`, `section`, `readingTime`, `license`, `licenseUrl`)
- TSX sections follow the component pattern in `page.tsx` — each section is a function `SectionN()` with a `toc` array and content
- Glossary: `docs/glossary.mdx`

---

## CI / CD

There is no `.github/workflows/` directory and no hosted CI runner. This is intentional, not an oversight: the project follows a local-only policy (see the global "Local-only code policy" rule), which means source code, configs, logs, and build artefacts must not leave the developer's machine without explicit confirmation. A hosted GitHub Actions runner would publish each push's source tree and test logs to GitHub's infrastructure, which is exactly what the policy forbids.

If you want pre-merge verification, run the suite locally inside the dev container before opening a pull request:

```sh
podman exec kaizen-dev bun test
podman exec kaizen-dev bun run --filter @kaizen/web test:e2e
podman exec kaizen-dev bun run --filter @kaizen/web lint
podman exec kaizen-dev bun run --filter @kaizen/web type-check
```

A self-hosted runner on a trusted machine is fine if a deployment ever needs CI gating — set one up only with explicit user approval and document the trust boundary here.

## Password reset

The application has **no self-service password reset flow**. Resetting a forgotten password requires an `admin`-or-higher user (or `super_admin` across tenants) to invoke `PATCH /users/:id/password` from the admin UI. Users who know their current password can change it themselves via the same endpoint with `currentPassword` supplied.

This is a deliberate scope choice for the current release — adding a self-serve flow means an email transport, signed reset tokens with their own expiry/denylist, and a separate password-change UI. The plan is to add it when an email transport is on the roadmap; until then, document the admin path in the user-facing docs.

## Submitting Changes

1. Open an issue first for significant changes
2. Fork and create a branch (`feature/my-feature` or `fix/my-fix`)
3. Follow the coding conventions above
4. Write or update tests
5. Rebuild and test in the dev container
6. Open a pull request against `main`

All contributions are licensed under CC BY-SA 4.0.

---

## License

See [LICENSE.md](./LICENSE.md). All guide content and contributions are licensed under Creative Commons Attribution-ShareAlike 4.0 International.
