// Schema barrel — re-exports all tables for Drizzle and application use
//
// Timestamps: every *_UTC column is a TIMESTAMP with DEFAULT (UTC_TIMESTAMP())
// (utc.ts; migration 0016 moved existing databases over from now()).
//   - MariaDB stores TIMESTAMP as a UTC epoch value; the session zone only
//     changes how it is rendered.
//   - Every connection (API pool, migrate, seed, cleanup) uses
//     time_zone = '+00:00' and mysql2 timezone 'Z'.
//   - updated_at_UTC keeps ON UPDATE CURRENT_TIMESTAMP (.onUpdateNow()):
//     MariaDB rejects `ON UPDATE UTC_TIMESTAMP()`. On these UTC sessions
//     CURRENT_TIMESTAMP equals UTC_TIMESTAMP(), so the value is still UTC.
// Optimistically locked writes set updated_at_UTC explicitly
// (apps/api/src/lib/concurrency.ts nextUpdatedAt).
export * from './lookups'
export * from './tenants'
export * from './items'
export * from './core'
export * from './auth-attempts'
