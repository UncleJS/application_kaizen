import { int, varchar, timestamp, bigint, mysqlTable, index, unique } from 'drizzle-orm/mysql-core'
import { utcNow } from './utc'

// ─── auth_attempts — DB-backed login rate limiter ─────────────────────────────
// One row per (ip, email). The login route resets the window when it expires.
// Successful login soft-archives the row; the next failure reuses it.
// Cleanup (scripts/cleanup-auth-tables.ts) soft-archives rows whose window is long past.
export const authAttempts = mysqlTable('auth_attempts', {
  id:             bigint('id', { mode: 'number' }).autoincrement().primaryKey(),
  ipAddress:      varchar('ip_address', { length: 45 }).notNull(),
  email:          varchar('email', { length: 255 }).notNull(),
  tenantId:       int('tenant_id').notNull(),
  windowStartAt:  timestamp('window_start_UTC').default(utcNow).notNull(),
  attempts:       int('attempts').default(1).notNull(),
  lastAttemptAt:  timestamp('last_attempt_at_UTC').default(utcNow).notNull(),
  archivedAt:     timestamp('archived_at_UTC'),
}, (t) => ({
  // One live counter per caller. A later window reuses the row.
  uqAuthAttemptsIpEmail: unique('uq_auth_attempts_ip_email').on(t.ipAddress, t.email),
  // Used by the cleanup job.
  idxAuthAttemptsWindow: index('idx_auth_attempts_window').on(t.windowStartAt),
}))
