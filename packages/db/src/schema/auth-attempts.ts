import { int, varchar, timestamp, bigint, mysqlTable, index } from 'drizzle-orm/mysql-core'

// ─── auth_attempts — DB-backed login rate limiter ─────────────────────────────
// One row per (ip, email, tenant_id) per ~15-minute window. The login route
// increments `attempts` on each failed login within the window; cleanup
// (scripts/cleanup-auth-tables.ts) soft-archives rows whose window is long past.
// Archive-only: rows are never hard-deleted.
export const authAttempts = mysqlTable('auth_attempts', {
  id:             bigint('id', { mode: 'number' }).autoincrement().primaryKey(),
  ipAddress:      varchar('ip_address', { length: 45 }).notNull(),
  email:          varchar('email', { length: 255 }).notNull(),
  tenantId:       int('tenant_id').notNull(),
  windowStartAt:  timestamp('window_start_UTC').defaultNow().notNull(),
  attempts:       int('attempts').default(1).notNull(),
  lastAttemptAt:  timestamp('last_attempt_at_UTC').defaultNow().notNull(),
  archivedAt:     timestamp('archived_at_UTC'),
}, (t) => ({
  // Hot path: look up the active window for a given (ip, email, tenant) tuple.
  idxAuthAttemptsKey:    index('idx_auth_attempts_key').on(t.ipAddress, t.email, t.tenantId, t.windowStartAt),
  // Used by the cleanup job.
  idxAuthAttemptsWindow: index('idx_auth_attempts_window').on(t.windowStartAt),
}))
