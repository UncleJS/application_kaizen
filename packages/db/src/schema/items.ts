import { int, varchar, text, boolean, timestamp, bigint, mysqlTable, index } from 'drizzle-orm/mysql-core'

// ─── items — unified table for ideas, problems, and incidents ─────────────────
// item_type_id → lkp_item_type  (improvement_idea | problem | incident | near_miss | etc.)
// category_id  → lkp_category
// status_id    → lkp_status     (entity_type = 'item')
// priority_id  → lkp_priority
// impact_id    → lkp_impact
// likelihood_id→ lkp_likelihood
// assigned_to  → users          (required, not nullable)
// created_by   → users
// team_id      → teams
// area_id      → process_areas
// ─────────────────────────────────────────────────────────────────────────────
export const items = mysqlTable('items', {
  id:            bigint('id', { mode: 'number' }).unsigned().autoincrement().primaryKey(),
  tenantId:      int('tenant_id').unsigned().notNull(),
  refNumber:     varchar('ref_number', { length: 32 }).notNull(), // e.g. KZ-2026-0001
  title:         varchar('title', { length: 512 }).notNull(),
  description:   text('description'),

  // Lookup FKs — no ENUMs
  itemTypeId:    int('item_type_id').unsigned().notNull(),
  categoryId:    int('category_id').unsigned(),
  statusId:      int('status_id').unsigned().notNull(),
  priorityId:    int('priority_id').unsigned(),
  impactId:      int('impact_id').unsigned(),
  likelihoodId:  int('likelihood_id').unsigned(),

  // Ownership — both required
  assignedTo:    int('assigned_to').unsigned().notNull(),
  createdBy:     int('created_by').unsigned().notNull(),
  updatedBy:     int('updated_by').unsigned(),

  // Grouping
  teamId:        int('team_id').unsigned(),
  areaId:        int('area_id').unsigned(),

  // Dates
  dueDate:       timestamp('due_date'),
  resolvedAt:    timestamp('resolved_at'),
  verifiedAt:    timestamp('verified_at'),
  closedAt:      timestamp('closed_at'),

  // Risk score — computed: impact × likelihood (stored for fast querying)
  riskScore:     int('risk_score').unsigned(),

  // Linked items (e.g. problem that spawned from an incident)
  parentId:      bigint('parent_id', { mode: 'number' }).unsigned(),

  createdAt:     timestamp('created_at').defaultNow().notNull(),
  updatedAt:     timestamp('updated_at').defaultNow().onUpdateNow().notNull(),
  archivedAt:    timestamp('archived_at'),
  archivedBy:    int('archived_by').unsigned(),
}, (t) => [
  index('idx_items_tenant').on(t.tenantId),
  index('idx_items_status').on(t.tenantId, t.statusId),
  index('idx_items_assigned').on(t.tenantId, t.assignedTo),
  index('idx_items_team').on(t.tenantId, t.teamId),
  index('idx_items_area').on(t.tenantId, t.areaId),
  index('idx_items_type').on(t.tenantId, t.itemTypeId),
  index('idx_items_due').on(t.tenantId, t.dueDate),
  index('idx_items_ref').on(t.tenantId, t.refNumber),
])

// ─── actions — tasks that come out of items / RCA ─────────────────────────────
export const actions = mysqlTable('actions', {
  id:          bigint('id', { mode: 'number' }).unsigned().autoincrement().primaryKey(),
  tenantId:    int('tenant_id').unsigned().notNull(),
  itemId:      bigint('item_id', { mode: 'number' }).unsigned().notNull(),
  rcaId:       bigint('rca_id', { mode: 'number' }).unsigned(),
  title:       varchar('title', { length: 512 }).notNull(),
  description: text('description'),

  // Lookup FKs
  statusId:    int('status_id').unsigned().notNull(), // lkp_status entity_type='action'
  priorityId:  int('priority_id').unsigned(),

  // Ownership — required
  assignedTo:  int('assigned_to').unsigned().notNull(),
  createdBy:   int('created_by').unsigned().notNull(),
  updatedBy:   int('updated_by').unsigned(),
  teamId:      int('team_id').unsigned(),

  dueDate:     timestamp('due_date'),
  completedAt: timestamp('completed_at'),

  createdAt:   timestamp('created_at').defaultNow().notNull(),
  updatedAt:   timestamp('updated_at').defaultNow().onUpdateNow().notNull(),
  archivedAt:  timestamp('archived_at'),
  archivedBy:  int('archived_by').unsigned(),
}, (t) => [
  index('idx_actions_tenant').on(t.tenantId),
  index('idx_actions_item').on(t.itemId),
  index('idx_actions_assigned').on(t.tenantId, t.assignedTo),
  index('idx_actions_status').on(t.tenantId, t.statusId),
  index('idx_actions_due').on(t.tenantId, t.dueDate),
])

// ─── rca — root cause analysis records ───────────────────────────────────────
export const rca = mysqlTable('rca', {
  id:               bigint('id', { mode: 'number' }).unsigned().autoincrement().primaryKey(),
  tenantId:         int('tenant_id').unsigned().notNull(),
  itemId:           bigint('item_id', { mode: 'number' }).unsigned().notNull(),

  problemStatement: text('problem_statement').notNull(),

  // Lookup FKs
  methodId:         int('method_id').unsigned().notNull(), // lkp_rca_method
  statusId:         int('status_id').unsigned().notNull(), // lkp_status entity_type='rca'

  // Ownership — required
  assignedTo:       int('assigned_to').unsigned().notNull(), // lead analyst
  createdBy:        int('created_by').unsigned().notNull(),
  updatedBy:        int('updated_by').unsigned(),
  reviewedBy:       int('reviewed_by').unsigned(),
  reviewedAt:       timestamp('reviewed_at'),

  notes:            text('notes'),

  createdAt:        timestamp('created_at').defaultNow().notNull(),
  updatedAt:        timestamp('updated_at').defaultNow().onUpdateNow().notNull(),
  archivedAt:       timestamp('archived_at'),
  archivedBy:       int('archived_by').unsigned(),
}, (t) => [
  index('idx_rca_tenant').on(t.tenantId),
  index('idx_rca_item').on(t.itemId),
  index('idx_rca_assigned').on(t.tenantId, t.assignedTo),
])

// ─── rca_whys — the 5-Why chain ───────────────────────────────────────────────
export const rcaWhys = mysqlTable('rca_whys', {
  id:         int('id').unsigned().autoincrement().primaryKey(),
  rcaId:      bigint('rca_id', { mode: 'number' }).unsigned().notNull(),
  step:       int('step').unsigned().notNull(), // 1..5
  why:        text('why').notNull(),
  because:    text('because'),
  createdAt:  timestamp('created_at').defaultNow().notNull(),
}, (t) => [
  index('idx_rca_whys_rca').on(t.rcaId),
])

// ─── rca_contributors — fishbone / Ishikawa contributing factors ──────────────
export const rcaContributors = mysqlTable('rca_contributors', {
  id:           int('id').unsigned().autoincrement().primaryKey(),
  rcaId:        bigint('rca_id', { mode: 'number' }).unsigned().notNull(),
  categoryId:   int('category_id').unsigned().notNull(), // lkp_rca_category
  factor:       text('factor').notNull(),
  isRootCause:  boolean('is_root_cause').default(false).notNull(),
  createdAt:    timestamp('created_at').defaultNow().notNull(),
}, (t) => [
  index('idx_rca_contrib_rca').on(t.rcaId),
])

// ─── benefits — measurable outcomes per item ─────────────────────────────────
export const benefits = mysqlTable('benefits', {
  id:              bigint('id', { mode: 'number' }).unsigned().autoincrement().primaryKey(),
  tenantId:        int('tenant_id').unsigned().notNull(),
  itemId:          bigint('item_id', { mode: 'number' }).unsigned().notNull(),

  benefitTypeId:   int('benefit_type_id').unsigned().notNull(), // lkp_benefit_type

  description:     text('description'),
  unit:            varchar('unit', { length: 64 }), // e.g. "hours/week", "defects/1000"
  baselineValue:   varchar('baseline_value', { length: 64 }),
  targetValue:     varchar('target_value', { length: 64 }),
  actualValue:     varchar('actual_value', { length: 64 }),
  measurementDate: timestamp('measurement_date'),

  // Ownership
  assignedTo:      int('assigned_to').unsigned().notNull(), // verifier
  createdBy:       int('created_by').unsigned().notNull(),
  updatedBy:       int('updated_by').unsigned(),
  verifiedBy:      int('verified_by').unsigned(),
  verifiedAt:      timestamp('verified_at'),

  createdAt:       timestamp('created_at').defaultNow().notNull(),
  updatedAt:       timestamp('updated_at').defaultNow().onUpdateNow().notNull(),
  archivedAt:      timestamp('archived_at'),
  archivedBy:      int('archived_by').unsigned(),
}, (t) => [
  index('idx_benefits_tenant').on(t.tenantId),
  index('idx_benefits_item').on(t.itemId),
])

// ─── waste_observations — Muda / Muri / Mura sightings ───────────────────────
export const wasteObservations = mysqlTable('waste_observations', {
  id:           bigint('id', { mode: 'number' }).unsigned().autoincrement().primaryKey(),
  tenantId:     int('tenant_id').unsigned().notNull(),
  wasteTypeId:  int('waste_type_id').unsigned().notNull(), // lkp_waste_type
  areaId:       int('area_id').unsigned(),
  description:  text('description').notNull(),
  statusId:     int('status_id').unsigned().notNull(), // lkp_status entity_type='item'
  linkedItemId: bigint('linked_item_id', { mode: 'number' }).unsigned(), // optional improvement
  assignedTo:   int('assigned_to').unsigned().notNull(),
  createdBy:    int('created_by').unsigned().notNull(),
  updatedBy:    int('updated_by').unsigned(),
  observedAt:   timestamp('observed_at').defaultNow().notNull(),
  createdAt:    timestamp('created_at').defaultNow().notNull(),
  updatedAt:    timestamp('updated_at').defaultNow().onUpdateNow().notNull(),
  archivedAt:   timestamp('archived_at'),
  archivedBy:   int('archived_by').unsigned(),
}, (t) => [
  index('idx_waste_tenant').on(t.tenantId),
  index('idx_waste_type').on(t.tenantId, t.wasteTypeId),
  index('idx_waste_area').on(t.tenantId, t.areaId),
  index('idx_waste_assigned').on(t.tenantId, t.assignedTo),
])
