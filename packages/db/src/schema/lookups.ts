import { int, varchar, text, boolean, timestamp, mysqlTable, index, unique } from 'drizzle-orm/mysql-core'
import { utcNow } from './utc'

// System rows keep tenant_id NULL. MariaDB treats NULL as distinct in a unique
// index, so finishUpgrade stores tenant_key = IFNULL(tenant_id, 0). Id 0 is unused.
// drizzle-orm 0.30 cannot declare a generated column, so this field is read-only
// here and is never written by inserts.

// ─── Base lookup columns (reused across all lkp_ tables) ─────────────────────
// Every lookup table:
//   - id          PK auto-increment
//   - tenant_id   nullable → null means system default (shared across tenants)
//   - code        unique slug used in application code
//   - label       human-readable display name
//   - description optional explanation
//   - color       optional hex for UI badges
//   - icon        optional icon name
//   - sort_order  controls UI ordering
//   - is_active   soft-disable without deleting
//   - is_system   true = shipped default, cannot be deleted by tenant
//   - created_at / updated_at UTC timestamps
// ─────────────────────────────────────────────────────────────────────────────

// lkp_item_type — what kind of thing is being tracked
export const lkpItemType = mysqlTable('lkp_item_type', {
  id:          int('id').autoincrement().primaryKey(),
  tenantId:    int('tenant_id'),
  code:        varchar('code', { length: 64 }).notNull(),
  label:       varchar('label', { length: 128 }).notNull(),
  description: text('description'),
  color:       varchar('color', { length: 16 }),
  icon:        varchar('icon', { length: 64 }),
  sortOrder:   int('sort_order').default(0).notNull(),
  isActive:    boolean('is_active').default(true).notNull(),
  isSystem:    boolean('is_system').default(false).notNull(),
  // Generated: IFNULL(tenant_id, 0) STORED. Never written by the app (drizzle
  // 0.30 has no generated-column type, so it is typed as optional).
  tenantKey:   int('tenant_key'),
  createdAt:   timestamp('created_at_UTC').default(utcNow).notNull(),
  updatedAt:   timestamp('updated_at_UTC').default(utcNow).onUpdateNow().notNull(),
}, (t) => ({
  idxLkpItemTypeTenant: index('idx_lkp_item_type_tenant').on(t.tenantId),
  uqLkpItemTypeCode:    unique('uq_lkp_item_type_tenant_key').on(t.tenantKey, t.code),
}))

// lkp_category — business area or theme
export const lkpCategory = mysqlTable('lkp_category', {
  id:          int('id').autoincrement().primaryKey(),
  tenantId:    int('tenant_id'),
  code:        varchar('code', { length: 64 }).notNull(),
  label:       varchar('label', { length: 128 }).notNull(),
  description: text('description'),
  color:       varchar('color', { length: 16 }),
  icon:        varchar('icon', { length: 64 }),
  sortOrder:   int('sort_order').default(0).notNull(),
  isActive:    boolean('is_active').default(true).notNull(),
  isSystem:    boolean('is_system').default(false).notNull(),
  // Generated: IFNULL(tenant_id, 0) STORED. Never written by the app (drizzle
  // 0.30 has no generated-column type, so it is typed as optional).
  tenantKey:   int('tenant_key'),
  createdAt:   timestamp('created_at_UTC').default(utcNow).notNull(),
  updatedAt:   timestamp('updated_at_UTC').default(utcNow).onUpdateNow().notNull(),
}, (t) => ({
  idxLkpCategoryTenant: index('idx_lkp_category_tenant').on(t.tenantId),
  uqLkpCategoryCode:    unique('uq_lkp_category_tenant_key').on(t.tenantKey, t.code),
}))

// lkp_status — per entity_type status values (no ENUMs)
export const lkpStatus = mysqlTable('lkp_status', {
  id:          int('id').autoincrement().primaryKey(),
  entityType:  varchar('entity_type', { length: 64 }).notNull(), // 'item' | 'action' | 'rca' | etc.
  code:        varchar('code', { length: 64 }).notNull(),
  label:       varchar('label', { length: 128 }).notNull(),
  description: text('description'),
  color:       varchar('color', { length: 16 }),
  icon:        varchar('icon', { length: 64 }),
  sortOrder:   int('sort_order').default(0).notNull(),
  isActive:    boolean('is_active').default(true).notNull(),
  isSystem:    boolean('is_system').default(true).notNull(),
  createdAt:   timestamp('created_at_UTC').default(utcNow).notNull(),
  updatedAt:   timestamp('updated_at_UTC').default(utcNow).onUpdateNow().notNull(),
}, (t) => ({
  idxLkpStatusEntity:      index('idx_lkp_status_entity').on(t.entityType),
  uqLkpStatusEntityCode:   unique('uq_lkp_status_entity_code').on(t.entityType, t.code),
}))

// lkp_priority — criticality of an item
export const lkpPriority = mysqlTable('lkp_priority', {
  id:          int('id').autoincrement().primaryKey(),
  code:        varchar('code', { length: 64 }).notNull().unique(),
  label:       varchar('label', { length: 128 }).notNull(),
  description: text('description'),
  color:       varchar('color', { length: 16 }),
  icon:        varchar('icon', { length: 64 }),
  sortOrder:   int('sort_order').default(0).notNull(),
  isActive:    boolean('is_active').default(true).notNull(),
  isSystem:    boolean('is_system').default(true).notNull(),
  createdAt:   timestamp('created_at_UTC').default(utcNow).notNull(),
  updatedAt:   timestamp('updated_at_UTC').default(utcNow).onUpdateNow().notNull(),
})

// lkp_impact — expected magnitude of improvement or severity of problem
export const lkpImpact = mysqlTable('lkp_impact', {
  id:          int('id').autoincrement().primaryKey(),
  code:        varchar('code', { length: 64 }).notNull().unique(),
  label:       varchar('label', { length: 128 }).notNull(),
  description: text('description'),
  color:       varchar('color', { length: 16 }),
  sortOrder:   int('sort_order').default(0).notNull(),
  isActive:    boolean('is_active').default(true).notNull(),
  isSystem:    boolean('is_system').default(true).notNull(),
  createdAt:   timestamp('created_at_UTC').default(utcNow).notNull(),
  updatedAt:   timestamp('updated_at_UTC').default(utcNow).onUpdateNow().notNull(),
})

// lkp_likelihood — probability of recurrence (risk scoring)
export const lkpLikelihood = mysqlTable('lkp_likelihood', {
  id:          int('id').autoincrement().primaryKey(),
  code:        varchar('code', { length: 64 }).notNull().unique(),
  label:       varchar('label', { length: 128 }).notNull(),
  description: text('description'),
  color:       varchar('color', { length: 16 }),
  sortOrder:   int('sort_order').default(0).notNull(),
  isActive:    boolean('is_active').default(true).notNull(),
  isSystem:    boolean('is_system').default(true).notNull(),
  createdAt:   timestamp('created_at_UTC').default(utcNow).notNull(),
  updatedAt:   timestamp('updated_at_UTC').default(utcNow).onUpdateNow().notNull(),
})

// lkp_rca_method — which RCA methodology was used
export const lkpRcaMethod = mysqlTable('lkp_rca_method', {
  id:          int('id').autoincrement().primaryKey(),
  tenantId:    int('tenant_id'),
  code:        varchar('code', { length: 64 }).notNull(),
  label:       varchar('label', { length: 128 }).notNull(),
  description: text('description'),
  sortOrder:   int('sort_order').default(0).notNull(),
  isActive:    boolean('is_active').default(true).notNull(),
  isSystem:    boolean('is_system').default(false).notNull(),
  // Generated: IFNULL(tenant_id, 0) STORED (migration 0015). Never written by the app.
  tenantKey:   int('tenant_key'),
  createdAt:   timestamp('created_at_UTC').default(utcNow).notNull(),
  updatedAt:   timestamp('updated_at_UTC').default(utcNow).onUpdateNow().notNull(),
}, (t) => ({
  idxLkpRcaMethodTenant: index('idx_lkp_rca_method_tenant').on(t.tenantId),
  uqLkpRcaMethodCode:    unique('uq_lkp_rca_method_tenant_key').on(t.tenantKey, t.code),
}))

// lkp_rca_category — fishbone diagram arms / root cause categories
export const lkpRcaCategory = mysqlTable('lkp_rca_category', {
  id:          int('id').autoincrement().primaryKey(),
  tenantId:    int('tenant_id'),
  code:        varchar('code', { length: 64 }).notNull(),
  label:       varchar('label', { length: 128 }).notNull(),
  description: text('description'),
  sortOrder:   int('sort_order').default(0).notNull(),
  isActive:    boolean('is_active').default(true).notNull(),
  isSystem:    boolean('is_system').default(false).notNull(),
  // Generated: IFNULL(tenant_id, 0) STORED (migration 0015). Never written by the app.
  tenantKey:   int('tenant_key'),
  createdAt:   timestamp('created_at_UTC').default(utcNow).notNull(),
  updatedAt:   timestamp('updated_at_UTC').default(utcNow).onUpdateNow().notNull(),
}, (t) => ({
  idxLkpRcaCategoryTenant: index('idx_lkp_rca_category_tenant').on(t.tenantId),
  uqLkpRcaCategoryCode:    unique('uq_lkp_rca_category_tenant_key').on(t.tenantKey, t.code),
}))

// lkp_benefit_type — what kind of value an improvement delivers
export const lkpBenefitType = mysqlTable('lkp_benefit_type', {
  id:          int('id').autoincrement().primaryKey(),
  tenantId:    int('tenant_id'),
  code:        varchar('code', { length: 64 }).notNull(),
  label:       varchar('label', { length: 128 }).notNull(),
  description: text('description'),
  unitExamples: varchar('unit_examples', { length: 255 }),
  sortOrder:   int('sort_order').default(0).notNull(),
  isActive:    boolean('is_active').default(true).notNull(),
  isSystem:    boolean('is_system').default(false).notNull(),
  // Generated: IFNULL(tenant_id, 0) STORED. Never written by the app (drizzle
  // 0.30 has no generated-column type, so it is typed as optional).
  tenantKey:   int('tenant_key'),
  createdAt:   timestamp('created_at_UTC').default(utcNow).notNull(),
  updatedAt:   timestamp('updated_at_UTC').default(utcNow).onUpdateNow().notNull(),
}, (t) => ({
  idxLkpBenefitTypeTenant: index('idx_lkp_benefit_type_tenant').on(t.tenantId),
  uqLkpBenefitTypeCode:    unique('uq_lkp_benefit_type_tenant_key').on(t.tenantKey, t.code),
}))

// lkp_waste_type — Muda (8 DOWNTIME) + Muri + Mura
export const lkpWasteType = mysqlTable('lkp_waste_type', {
  id:          int('id').autoincrement().primaryKey(),
  code:        varchar('code', { length: 64 }).notNull().unique(),
  label:       varchar('label', { length: 128 }).notNull(),
  threeM:      varchar('three_m', { length: 16 }).notNull(), // 'muda' | 'muri' | 'mura'
  description: text('description'),
  color:       varchar('color', { length: 16 }),
  sortOrder:   int('sort_order').default(0).notNull(),
  isActive:    boolean('is_active').default(true).notNull(),
  isSystem:    boolean('is_system').default(true).notNull(),
  createdAt:   timestamp('created_at_UTC').default(utcNow).notNull(),
  updatedAt:   timestamp('updated_at_UTC').default(utcNow).onUpdateNow().notNull(),
})
