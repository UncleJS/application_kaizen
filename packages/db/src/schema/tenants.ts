import { int, varchar, text, boolean, timestamp, bigint, mysqlTable, index, unique } from 'drizzle-orm/mysql-core'
import { utcNow } from './utc'

// ─── tenants ──────────────────────────────────────────────────────────────────
export const tenants = mysqlTable('tenants', {
  id:          int('id').autoincrement().primaryKey(),
  name:        varchar('name', { length: 255 }).notNull(),
  slug:        varchar('slug', { length: 128 }).notNull().unique(),
  logoUrl:     varchar('logo_url', { length: 512 }),
  isActive:    boolean('is_active').default(true).notNull(),
  createdAt:   timestamp('created_at_UTC').default(utcNow).notNull(),
  updatedAt:   timestamp('updated_at_UTC').default(utcNow).onUpdateNow().notNull(),
  archivedAt:  timestamp('archived_at_UTC'),
  archivedBy:  int('archived_by'),
})

// ─── users ────────────────────────────────────────────────────────────────────
export const users = mysqlTable('users', {
  id:           int('id').autoincrement().primaryKey(),
  tenantId:     int('tenant_id').notNull().references(() => tenants.id),
  roleId:       int('role_id').notNull().references(() => lkpRole.id),
  email:        varchar('email', { length: 255 }).notNull(),
  passwordHash: varchar('password_hash', { length: 255 }).notNull(),
  firstName:    varchar('first_name', { length: 128 }).notNull(),
  lastName:     varchar('last_name', { length: 128 }).notNull(),
  isSuperAdmin: boolean('is_super_admin').default(false).notNull(),
  isActive:     boolean('is_active').default(true).notNull(),
  // Bumped on password, role, deactivate, and archive so existing JWTs die immediately.
  tokenVersion: int('token_version').default(0).notNull(),
  lastLoginAt:  timestamp('last_login_at_UTC'),
  createdAt:    timestamp('created_at_UTC').default(utcNow).notNull(),
  updatedAt:    timestamp('updated_at_UTC').default(utcNow).onUpdateNow().notNull(),
  archivedAt:   timestamp('archived_at_UTC'),
  archivedBy:   int('archived_by'),
}, (t) => ({
  uqEmailTenant:  unique('uq_email_tenant').on(t.email, t.tenantId),
  idxUsersTenant: index('idx_users_tenant').on(t.tenantId),
}))

// ─── tenant_users — DEPRECATED ────────────────────────────────────────────────
// Users are now directly tenant-scoped via users.tenantId and users.roleId.
// This table is kept for historical reference only and is no longer used by
// application code. Archive-only: no data will ever be deleted from this table.
export const tenantUsers = mysqlTable('tenant_users', {
  id:        int('id').autoincrement().primaryKey(),
  tenantId:  int('tenant_id').notNull().references(() => tenants.id),
  userId:    int('user_id').notNull().references(() => users.id),
  // role is a FK to lkp_role (not an ENUM)
  roleId:    int('role_id').notNull().references(() => lkpRole.id),
  isActive:  boolean('is_active').default(true).notNull(),
  createdAt: timestamp('created_at_UTC').default(utcNow).notNull(),
  updatedAt: timestamp('updated_at_UTC').default(utcNow).onUpdateNow().notNull(),
  archivedAt: timestamp('archived_at_UTC'),
}, (t) => ({
  uqTenantUser:           unique('uq_tenant_user').on(t.tenantId, t.userId),
  idxTenantUsersTenant:   index('idx_tenant_users_tenant').on(t.tenantId),
  idxTenantUsersUser:     index('idx_tenant_users_user').on(t.userId),
}))

// ─── lkp_role — tenant roles (FK, not ENUM) ───────────────────────────────────
export const lkpRole = mysqlTable('lkp_role', {
  id:          int('id').autoincrement().primaryKey(),
  code:        varchar('code', { length: 64 }).notNull().unique(),
  label:       varchar('label', { length: 128 }).notNull(),
  description: text('description'),
  sortOrder:   int('sort_order').default(0).notNull(),
  isActive:    boolean('is_active').default(true).notNull(),
  isSystem:    boolean('is_system').default(true).notNull(),
  createdAt:   timestamp('created_at_UTC').default(utcNow).notNull(),
  updatedAt:   timestamp('updated_at_UTC').default(utcNow).onUpdateNow().notNull(),
})

// ─── teams ────────────────────────────────────────────────────────────────────
export const teams = mysqlTable('teams', {
  id:          int('id').autoincrement().primaryKey(),
  tenantId:    int('tenant_id').notNull().references(() => tenants.id),
  name:        varchar('name', { length: 255 }).notNull(),
  description: text('description'),
  leaderId:    int('leader_id').references(() => users.id),
  isActive:    boolean('is_active').default(true).notNull(),
  createdAt:   timestamp('created_at_UTC').default(utcNow).notNull(),
  updatedAt:   timestamp('updated_at_UTC').default(utcNow).onUpdateNow().notNull(),
  archivedAt:  timestamp('archived_at_UTC'),
  archivedBy:  int('archived_by'),
}, (t) => ({
  idxTeamsTenant: index('idx_teams_tenant').on(t.tenantId),
}))

// ─── process_areas — factory/office areas for scoping items ──────────────────
export const processAreas = mysqlTable('process_areas', {
  id:          int('id').autoincrement().primaryKey(),
  tenantId:    int('tenant_id').notNull().references(() => tenants.id),
  name:        varchar('name', { length: 255 }).notNull(),
  description: text('description'),
  parentId:    int('parent_id'),
  // ↑ Intentionally no .references() — Drizzle/MySQL cascade semantics on self-referential
  // FKs can cause issues with archive-only lifecycle (archived parent still needs live children).
  // Application layer validates parentId in the areas-teams route (same-tenant, not archived).
  isActive:    boolean('is_active').default(true).notNull(),
  createdAt:   timestamp('created_at_UTC').default(utcNow).notNull(),
  updatedAt:   timestamp('updated_at_UTC').default(utcNow).onUpdateNow().notNull(),
  archivedAt:  timestamp('archived_at_UTC'),
  archivedBy:  int('archived_by'),
}, (t) => ({
  idxProcessAreasTenant: index('idx_process_areas_tenant').on(t.tenantId),
  idxProcessAreasParent: index('idx_process_areas_parent').on(t.parentId),
}))
