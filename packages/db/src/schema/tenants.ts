import { int, varchar, text, boolean, timestamp, bigint, mysqlTable, index, unique } from 'drizzle-orm/mysql-core'

// ─── tenants ──────────────────────────────────────────────────────────────────
export const tenants = mysqlTable('tenants', {
  id:          int('id').unsigned().autoincrement().primaryKey(),
  name:        varchar('name', { length: 255 }).notNull(),
  slug:        varchar('slug', { length: 128 }).notNull().unique(),
  logoUrl:     varchar('logo_url', { length: 512 }),
  isActive:    boolean('is_active').default(true).notNull(),
  createdAt:   timestamp('created_at').defaultNow().notNull(),
  updatedAt:   timestamp('updated_at').defaultNow().onUpdateNow().notNull(),
  archivedAt:  timestamp('archived_at'),
  archivedBy:  int('archived_by').unsigned(),
})

// ─── users ────────────────────────────────────────────────────────────────────
export const users = mysqlTable('users', {
  id:           int('id').unsigned().autoincrement().primaryKey(),
  email:        varchar('email', { length: 255 }).notNull().unique(),
  passwordHash: varchar('password_hash', { length: 255 }).notNull(),
  firstName:    varchar('first_name', { length: 128 }).notNull(),
  lastName:     varchar('last_name', { length: 128 }).notNull(),
  isSuperAdmin: boolean('is_super_admin').default(false).notNull(),
  isActive:     boolean('is_active').default(true).notNull(),
  lastLoginAt:  timestamp('last_login_at'),
  createdAt:    timestamp('created_at').defaultNow().notNull(),
  updatedAt:    timestamp('updated_at').defaultNow().onUpdateNow().notNull(),
  archivedAt:   timestamp('archived_at'),
  archivedBy:   int('archived_by').unsigned(),
})

// ─── tenant_users — user membership + role per tenant ─────────────────────────
export const tenantUsers = mysqlTable('tenant_users', {
  id:        int('id').unsigned().autoincrement().primaryKey(),
  tenantId:  int('tenant_id').unsigned().notNull(),
  userId:    int('user_id').unsigned().notNull(),
  // role is a FK to lkp_role (not an ENUM)
  roleId:    int('role_id').unsigned().notNull(),
  isActive:  boolean('is_active').default(true).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().onUpdateNow().notNull(),
  archivedAt: timestamp('archived_at'),
}, (t) => [
  unique('uq_tenant_user').on(t.tenantId, t.userId),
  index('idx_tenant_users_tenant').on(t.tenantId),
  index('idx_tenant_users_user').on(t.userId),
])

// ─── lkp_role — tenant roles (FK, not ENUM) ───────────────────────────────────
export const lkpRole = mysqlTable('lkp_role', {
  id:          int('id').unsigned().autoincrement().primaryKey(),
  code:        varchar('code', { length: 64 }).notNull().unique(),
  label:       varchar('label', { length: 128 }).notNull(),
  description: text('description'),
  sortOrder:   int('sort_order').unsigned().default(0).notNull(),
  isActive:    boolean('is_active').default(true).notNull(),
  isSystem:    boolean('is_system').default(true).notNull(),
  createdAt:   timestamp('created_at').defaultNow().notNull(),
  updatedAt:   timestamp('updated_at').defaultNow().onUpdateNow().notNull(),
})

// ─── teams ────────────────────────────────────────────────────────────────────
export const teams = mysqlTable('teams', {
  id:          int('id').unsigned().autoincrement().primaryKey(),
  tenantId:    int('tenant_id').unsigned().notNull(),
  name:        varchar('name', { length: 255 }).notNull(),
  description: text('description'),
  leaderId:    int('leader_id').unsigned(),
  isActive:    boolean('is_active').default(true).notNull(),
  createdAt:   timestamp('created_at').defaultNow().notNull(),
  updatedAt:   timestamp('updated_at').defaultNow().onUpdateNow().notNull(),
  archivedAt:  timestamp('archived_at'),
  archivedBy:  int('archived_by').unsigned(),
}, (t) => [
  index('idx_teams_tenant').on(t.tenantId),
])

// ─── process_areas — factory/office areas for scoping items ──────────────────
export const processAreas = mysqlTable('process_areas', {
  id:          int('id').unsigned().autoincrement().primaryKey(),
  tenantId:    int('tenant_id').unsigned().notNull(),
  name:        varchar('name', { length: 255 }).notNull(),
  description: text('description'),
  parentId:    int('parent_id').unsigned(), // hierarchical: sub-areas
  isActive:    boolean('is_active').default(true).notNull(),
  createdAt:   timestamp('created_at').defaultNow().notNull(),
  updatedAt:   timestamp('updated_at').defaultNow().onUpdateNow().notNull(),
  archivedAt:  timestamp('archived_at'),
  archivedBy:  int('archived_by').unsigned(),
}, (t) => [
  index('idx_process_areas_tenant').on(t.tenantId),
  index('idx_process_areas_parent').on(t.parentId),
])
