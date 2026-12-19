import { int, varchar, text, boolean, timestamp, bigint, mysqlTable, index, unique } from 'drizzle-orm/mysql-core'
import { utcNow } from './utc'
import { tenants, users, teams, processAreas } from './tenants'
import {
  lkpItemType,
  lkpCategory,
  lkpStatus,
  lkpPriority,
  lkpImpact,
  lkpLikelihood,
  lkpRcaMethod,
  lkpRcaCategory,
  lkpBenefitType,
  lkpWasteType,
} from './lookups'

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
  id:            bigint('id', { mode: 'number' }).autoincrement().primaryKey(),
  tenantId:      int('tenant_id').notNull().references(() => tenants.id),
  refNumber:     varchar('ref_number', { length: 32 }).notNull(), // e.g. KZ-2026-0001
  title:         varchar('title', { length: 512 }).notNull(),
  description:   text('description'),

  // Lookup FKs — no ENUMs
  itemTypeId:    int('item_type_id').notNull().references(() => lkpItemType.id),
  categoryId:    int('category_id').references(() => lkpCategory.id),
  statusId:      int('status_id').notNull().references(() => lkpStatus.id),
  priorityId:    int('priority_id').references(() => lkpPriority.id),
  impactId:      int('impact_id').references(() => lkpImpact.id),
  likelihoodId:  int('likelihood_id').references(() => lkpLikelihood.id),

  // Ownership — both required
  assignedTo:    int('assigned_to').notNull().references(() => users.id),
  createdBy:     int('created_by').notNull().references(() => users.id),
  updatedBy:     int('updated_by').references(() => users.id),

  // Grouping
  teamId:        int('team_id').references(() => teams.id),
  areaId:        int('area_id').references(() => processAreas.id),

  // Dates
  dueDate:       timestamp('due_date_UTC'),
  resolvedAt:    timestamp('resolved_at_UTC'),
  verifiedAt:    timestamp('verified_at_UTC'),
  closedAt:      timestamp('closed_at_UTC'),

  // Risk score — computed: impact × likelihood (stored for fast querying)
  riskScore:     int('risk_score'),

  // Linked items (e.g. problem that spawned from an incident)
  parentId:      bigint('parent_id', { mode: 'number' }),

  createdAt:     timestamp('created_at_UTC').default(utcNow).notNull(),
  updatedAt:     timestamp('updated_at_UTC').default(utcNow).onUpdateNow().notNull(),
  archivedAt:    timestamp('archived_at_UTC'),
  archivedBy:    int('archived_by'),
}, (t) => ({
  idxItemsTenant:   index('idx_items_tenant').on(t.tenantId),
  idxItemsStatus:   index('idx_items_status').on(t.tenantId, t.statusId),
  idxItemsAssigned: index('idx_items_assigned').on(t.tenantId, t.assignedTo),
  idxItemsTeam:     index('idx_items_team').on(t.tenantId, t.teamId),
  idxItemsArea:     index('idx_items_area').on(t.tenantId, t.areaId),
  idxItemsType:     index('idx_items_type').on(t.tenantId, t.itemTypeId),
  idxItemsDue:      index('idx_items_due').on(t.tenantId, t.dueDate),
  uqItemsRef:       unique('uq_items_ref').on(t.tenantId, t.refNumber),
}))

// ─── actions — tasks that come out of items / RCA ─────────────────────────────
export const actions = mysqlTable('actions', {
  id:          bigint('id', { mode: 'number' }).autoincrement().primaryKey(),
  tenantId:    int('tenant_id').notNull().references(() => tenants.id),
  itemId:      bigint('item_id', { mode: 'number' }).notNull().references(() => items.id),
  rcaId:       bigint('rca_id', { mode: 'number' }),
  title:       varchar('title', { length: 512 }).notNull(),
  description: text('description'),

  // Lookup FKs
  statusId:    int('status_id').notNull().references(() => lkpStatus.id), // lkp_status entity_type='action'
  priorityId:  int('priority_id').references(() => lkpPriority.id),

  // Ownership — required
  assignedTo:  int('assigned_to').notNull().references(() => users.id),
  createdBy:   int('created_by').notNull().references(() => users.id),
  updatedBy:   int('updated_by').references(() => users.id),
  teamId:      int('team_id').references(() => teams.id),

  dueDate:     timestamp('due_date_UTC'),
  completedAt: timestamp('completed_at_UTC'),

  createdAt:   timestamp('created_at_UTC').default(utcNow).notNull(),
  updatedAt:   timestamp('updated_at_UTC').default(utcNow).onUpdateNow().notNull(),
  archivedAt:  timestamp('archived_at_UTC'),
  archivedBy:  int('archived_by'),
}, (t) => ({
  idxActionsTenant:   index('idx_actions_tenant').on(t.tenantId),
  idxActionsItem:     index('idx_actions_item').on(t.itemId),
  idxActionsAssigned: index('idx_actions_assigned').on(t.tenantId, t.assignedTo),
  idxActionsStatus:   index('idx_actions_status').on(t.tenantId, t.statusId),
  idxActionsDue:      index('idx_actions_due').on(t.tenantId, t.dueDate),
}))

// ─── rca — root cause analysis records ───────────────────────────────────────
export const rca = mysqlTable('rca', {
  id:               bigint('id', { mode: 'number' }).autoincrement().primaryKey(),
  tenantId:         int('tenant_id').notNull().references(() => tenants.id),
  itemId:           bigint('item_id', { mode: 'number' }).notNull().references(() => items.id),
  name:             varchar('name', { length: 160 }).notNull(),

  problemStatement: text('problem_statement').notNull(),

  // Lookup FKs
  methodId:         int('method_id').notNull().references(() => lkpRcaMethod.id), // lkp_rca_method
  statusId:         int('status_id').notNull().references(() => lkpStatus.id), // lkp_status entity_type='rca'

  // Ownership — required
  assignedTo:       int('assigned_to').notNull().references(() => users.id), // lead analyst
  createdBy:        int('created_by').notNull().references(() => users.id),
  updatedBy:        int('updated_by').references(() => users.id),
  reviewedBy:       int('reviewed_by').references(() => users.id),
  reviewedAt:       timestamp('reviewed_at_UTC'),

  notes:            text('notes'),

  createdAt:        timestamp('created_at_UTC').default(utcNow).notNull(),
  updatedAt:        timestamp('updated_at_UTC').default(utcNow).onUpdateNow().notNull(),
  archivedAt:       timestamp('archived_at_UTC'),
  archivedBy:       int('archived_by'),
}, (t) => ({
  idxRcaTenant:   index('idx_rca_tenant').on(t.tenantId),
  idxRcaItem:     index('idx_rca_item').on(t.itemId),
  idxRcaAssigned: index('idx_rca_assigned').on(t.tenantId, t.assignedTo),
}))

// ─── rca_whys — the 5-Why chain ───────────────────────────────────────────────
// Archive-only: PUT /rca/:id/whys soft-archives the existing chain before
// inserting the new one; reads filter `archived_at_UTC IS NULL`.
export const rcaWhys = mysqlTable('rca_whys', {
  id:           int('id').autoincrement().primaryKey(),
  rcaId:        bigint('rca_id', { mode: 'number' }).notNull().references(() => rca.id),
  step:         int('step').notNull(), // 1..5
  why:          text('why').notNull(),
  because:      text('because'),
  createdAt:    timestamp('created_at_UTC').default(utcNow).notNull(),
  archivedAt:   timestamp('archived_at_UTC'),
  archivedBy:   int('archived_by').references(() => users.id),
}, (t) => ({
  idxRcaWhysRca: index('idx_rca_whys_rca').on(t.rcaId),
}))

// ─── rca_contributors — fishbone / Ishikawa contributing factors ──────────────
// Archive-only: PUT /rca/:id/contributors soft-archives the previous set
// before inserting the new one; reads filter `archived_at_UTC IS NULL`.
export const rcaContributors = mysqlTable('rca_contributors', {
  id:           int('id').autoincrement().primaryKey(),
  rcaId:        bigint('rca_id', { mode: 'number' }).notNull().references(() => rca.id),
  categoryId:   int('category_id').notNull().references(() => lkpRcaCategory.id), // lkp_rca_category
  factor:       text('factor').notNull(),
  isRootCause:  boolean('is_root_cause').default(false).notNull(),
  createdAt:    timestamp('created_at_UTC').default(utcNow).notNull(),
  archivedAt:   timestamp('archived_at_UTC'),
  archivedBy:   int('archived_by').references(() => users.id),
}, (t) => ({
  idxRcaContribRca: index('idx_rca_contrib_rca').on(t.rcaId),
}))

// ─── benefits — measurable outcomes per item ─────────────────────────────────
export const benefits = mysqlTable('benefits', {
  id:              bigint('id', { mode: 'number' }).autoincrement().primaryKey(),
  tenantId:        int('tenant_id').notNull().references(() => tenants.id),
  itemId:          bigint('item_id', { mode: 'number' }).notNull().references(() => items.id),

  benefitTypeId:   int('benefit_type_id').notNull().references(() => lkpBenefitType.id), // lkp_benefit_type

  description:     text('description'),
  unit:            varchar('unit', { length: 64 }), // e.g. "hours/week", "defects/1000"
  baselineValue:   varchar('baseline_value', { length: 64 }),
  targetValue:     varchar('target_value', { length: 64 }),
  actualValue:     varchar('actual_value', { length: 64 }),
  // Date-only values, stored at noon UTC. baselineDate: when the baseline was
  // measured (migration 0017). measurementDate: when the actual was measured.
  baselineDate:    timestamp('baseline_date_UTC'),
  measurementDate: timestamp('measurement_date_UTC'),

  // Ownership
  assignedTo:      int('assigned_to').notNull().references(() => users.id), // verifier
  createdBy:       int('created_by').notNull().references(() => users.id),
  updatedBy:       int('updated_by').references(() => users.id),
  verifiedBy:      int('verified_by').references(() => users.id),
  verifiedAt:      timestamp('verified_at_UTC'),

  createdAt:       timestamp('created_at_UTC').default(utcNow).notNull(),
  updatedAt:       timestamp('updated_at_UTC').default(utcNow).onUpdateNow().notNull(),
  archivedAt:      timestamp('archived_at_UTC'),
  archivedBy:      int('archived_by'),
}, (t) => ({
  idxBenefitsTenant: index('idx_benefits_tenant').on(t.tenantId),
  idxBenefitsItem:   index('idx_benefits_item').on(t.itemId),
}))

// ─── waste_observations — Muda / Muri / Mura sightings ───────────────────────
export const wasteObservations = mysqlTable('waste_observations', {
  id:           bigint('id', { mode: 'number' }).autoincrement().primaryKey(),
  tenantId:     int('tenant_id').notNull().references(() => tenants.id),
  wasteTypeId:  int('waste_type_id').notNull().references(() => lkpWasteType.id), // lkp_waste_type
  areaId:       int('area_id').references(() => processAreas.id),
  description:  text('description').notNull(),
  statusId:     int('status_id').notNull().references(() => lkpStatus.id), // lkp_status entity_type='item'
  linkedItemId: bigint('linked_item_id', { mode: 'number' }).references(() => items.id), // optional improvement
  assignedTo:   int('assigned_to').notNull().references(() => users.id),
  createdBy:    int('created_by').notNull().references(() => users.id),
  updatedBy:    int('updated_by').references(() => users.id),
  observedAt:   timestamp('observed_at_UTC').default(utcNow).notNull(),
  createdAt:    timestamp('created_at_UTC').default(utcNow).notNull(),
  updatedAt:    timestamp('updated_at_UTC').default(utcNow).onUpdateNow().notNull(),
  archivedAt:   timestamp('archived_at_UTC'),
  archivedBy:   int('archived_by'),
}, (t) => ({
  idxWasteTenant:   index('idx_waste_tenant').on(t.tenantId),
  idxWasteType:     index('idx_waste_type').on(t.tenantId, t.wasteTypeId),
  idxWasteArea:     index('idx_waste_area').on(t.tenantId, t.areaId),
  idxWasteAssigned: index('idx_waste_assigned').on(t.tenantId, t.assignedTo),
}))
