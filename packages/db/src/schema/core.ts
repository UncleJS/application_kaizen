import { int, varchar, text, boolean, timestamp, bigint, json, mysqlTable, index } from 'drizzle-orm/mysql-core'

// ─── audit_log — generic immutable row-level audit log ───────────────────────
// Covers ALL entities. Written at application layer only.
// No UPDATE or DELETE ever runs against this table.
// Indexed for: entity lookup, user history, time-based queries.
// ─────────────────────────────────────────────────────────────────────────────
export const auditLog = mysqlTable('audit_log', {
  id:         bigint('id', { mode: 'number' }).unsigned().autoincrement().primaryKey(),
  tenantId:   int('tenant_id').unsigned().notNull(),

  // What was changed
  entityType: varchar('entity_type', { length: 64 }).notNull(),  // e.g. 'item', 'action', 'rca'
  entityId:   bigint('entity_id', { mode: 'number' }).unsigned().notNull(),

  // What happened — plain string, not ENUM
  // Values: INSERT | UPDATE | DELETE | STATUS_CHANGE | RESTORE | ASSIGN | VIEW
  action:     varchar('action', { length: 32 }).notNull(),

  // Who did it
  changedBy:  int('changed_by').unsigned().notNull(),
  changedAt:  timestamp('changed_at', { mode: 'date', fsp: 3 }).defaultNow().notNull(),

  // Snapshots — full row before and after; only changed keys in diff
  oldValues:  json('old_values'),
  newValues:  json('new_values'),
  diff:       json('diff'), // { field: { old: x, new: y } }

  // Request context
  ipAddress:  varchar('ip_address', { length: 45 }),
  userAgent:  varchar('user_agent', { length: 255 }),
  sessionId:  varchar('session_id', { length: 128 }),

  // Optional human-readable reason / note
  note:       text('note'),
}, (t) => [
  index('idx_audit_entity').on(t.tenantId, t.entityType, t.entityId, t.changedAt),
  index('idx_audit_user').on(t.tenantId, t.changedBy, t.changedAt),
  index('idx_audit_time').on(t.tenantId, t.changedAt),
  index('idx_audit_action').on(t.tenantId, t.action, t.changedAt),
])

// ─── kaizen_events — formal time-boxed improvement events ─────────────────────
export const kaizenEvents = mysqlTable('kaizen_events', {
  id:          bigint('id', { mode: 'number' }).unsigned().autoincrement().primaryKey(),
  tenantId:    int('tenant_id').unsigned().notNull(),
  title:       varchar('title', { length: 512 }).notNull(),
  description: text('description'),
  areaId:      int('area_id').unsigned(),
  teamId:      int('team_id').unsigned(),
  statusId:    int('status_id').unsigned().notNull(),
  assignedTo:  int('assigned_to').unsigned().notNull(), // event owner
  createdBy:   int('created_by').unsigned().notNull(),
  updatedBy:   int('updated_by').unsigned(),
  startDate:   timestamp('start_date'),
  endDate:     timestamp('end_date'),
  createdAt:   timestamp('created_at').defaultNow().notNull(),
  updatedAt:   timestamp('updated_at').defaultNow().onUpdateNow().notNull(),
  archivedAt:  timestamp('archived_at'),
  archivedBy:  int('archived_by').unsigned(),
}, (t) => [
  index('idx_kaizen_events_tenant').on(t.tenantId),
  index('idx_kaizen_events_assigned').on(t.tenantId, t.assignedTo),
])

// ─── kaizen_event_items — link table: events ↔ items ─────────────────────────
export const kaizenEventItems = mysqlTable('kaizen_event_items', {
  id:        int('id').unsigned().autoincrement().primaryKey(),
  eventId:   bigint('event_id', { mode: 'number' }).unsigned().notNull(),
  itemId:    bigint('item_id', { mode: 'number' }).unsigned().notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
}, (t) => [
  index('idx_kei_event').on(t.eventId),
  index('idx_kei_item').on(t.itemId),
])

// ─── a3_reports — Toyota A3 problem-solving reports ──────────────────────────
export const a3Reports = mysqlTable('a3_reports', {
  id:                bigint('id', { mode: 'number' }).unsigned().autoincrement().primaryKey(),
  tenantId:          int('tenant_id').unsigned().notNull(),
  itemId:            bigint('item_id', { mode: 'number' }).unsigned(),
  eventId:           bigint('event_id', { mode: 'number' }).unsigned(),
  title:             varchar('title', { length: 512 }).notNull(),
  statusId:          int('status_id').unsigned().notNull(),

  // A3 sections — structured text fields
  background:        text('background'),
  currentState:      text('current_state'),
  goal:              text('goal'),
  rootCauseSummary:  text('root_cause_summary'),
  countermeasures:   text('countermeasures'),
  implementationPlan: text('implementation_plan'),
  results:           text('results'),
  followUp:          text('follow_up'),

  // Ownership
  assignedTo:        int('assigned_to').unsigned().notNull(),
  createdBy:         int('created_by').unsigned().notNull(),
  updatedBy:         int('updated_by').unsigned(),
  approvedBy:        int('approved_by').unsigned(),
  approvedAt:        timestamp('approved_at'),

  createdAt:         timestamp('created_at').defaultNow().notNull(),
  updatedAt:         timestamp('updated_at').defaultNow().onUpdateNow().notNull(),
  archivedAt:        timestamp('archived_at'),
  archivedBy:        int('archived_by').unsigned(),
}, (t) => [
  index('idx_a3_tenant').on(t.tenantId),
  index('idx_a3_item').on(t.itemId),
  index('idx_a3_event').on(t.eventId),
])

// ─── kpis — key performance indicators per tenant/area ───────────────────────
export const kpis = mysqlTable('kpis', {
  id:           int('id').unsigned().autoincrement().primaryKey(),
  tenantId:     int('tenant_id').unsigned().notNull(),
  areaId:       int('area_id').unsigned(),
  teamId:       int('team_id').unsigned(),
  name:         varchar('name', { length: 255 }).notNull(),
  description:  text('description'),
  unit:         varchar('unit', { length: 64 }),
  targetValue:  varchar('target_value', { length: 64 }),
  baselineValue: varchar('baseline_value', { length: 64 }),
  // direction: 'higher_better' | 'lower_better' — stored as FK or plain string
  direction:    varchar('direction', { length: 32 }).default('higher_better').notNull(),
  assignedTo:   int('assigned_to').unsigned().notNull(),
  createdBy:    int('created_by').unsigned().notNull(),
  updatedBy:    int('updated_by').unsigned(),
  isActive:     boolean('is_active').default(true).notNull(),
  createdAt:    timestamp('created_at').defaultNow().notNull(),
  updatedAt:    timestamp('updated_at').defaultNow().onUpdateNow().notNull(),
  archivedAt:   timestamp('archived_at'),
  archivedBy:   int('archived_by').unsigned(),
}, (t) => [
  index('idx_kpis_tenant').on(t.tenantId),
  index('idx_kpis_area').on(t.tenantId, t.areaId),
])

// ─── kpi_entries — data points for each KPI ──────────────────────────────────
export const kpiEntries = mysqlTable('kpi_entries', {
  id:          bigint('id', { mode: 'number' }).unsigned().autoincrement().primaryKey(),
  kpiId:       int('kpi_id').unsigned().notNull(),
  tenantId:    int('tenant_id').unsigned().notNull(),
  value:       varchar('value', { length: 64 }).notNull(),
  note:        text('note'),
  recordedAt:  timestamp('recorded_at').notNull(),
  createdBy:   int('created_by').unsigned().notNull(),
  createdAt:   timestamp('created_at').defaultNow().notNull(),
  archivedAt:  timestamp('archived_at'),
}, (t) => [
  index('idx_kpi_entries_kpi').on(t.kpiId, t.recordedAt),
  index('idx_kpi_entries_tenant').on(t.tenantId, t.recordedAt),
])

// ─── audit_templates — 5S audit templates ────────────────────────────────────
export const auditTemplates = mysqlTable('audit_templates', {
  id:          int('id').unsigned().autoincrement().primaryKey(),
  tenantId:    int('tenant_id').unsigned().notNull(),
  name:        varchar('name', { length: 255 }).notNull(),
  description: text('description'),
  areaId:      int('area_id').unsigned(),
  isActive:    boolean('is_active').default(true).notNull(),
  createdBy:   int('created_by').unsigned().notNull(),
  updatedBy:   int('updated_by').unsigned(),
  createdAt:   timestamp('created_at').defaultNow().notNull(),
  updatedAt:   timestamp('updated_at').defaultNow().onUpdateNow().notNull(),
  archivedAt:  timestamp('archived_at'),
  archivedBy:  int('archived_by').unsigned(),
}, (t) => [
  index('idx_audit_tmpl_tenant').on(t.tenantId),
])

// ─── audit_template_items — checklist items within a template ─────────────────
export const auditTemplateItems = mysqlTable('audit_template_items', {
  id:           int('id').unsigned().autoincrement().primaryKey(),
  templateId:   int('template_id').unsigned().notNull(),
  // s_pillar: 'sort' | 'set' | 'shine' | 'standardise' | 'sustain' — stored as FK to lkp
  sPillarId:    int('s_pillar_id').unsigned().notNull(),
  question:     text('question').notNull(),
  guidance:     text('guidance'),
  maxScore:     int('max_score').unsigned().default(5).notNull(),
  sortOrder:    int('sort_order').unsigned().default(0).notNull(),
  isActive:     boolean('is_active').default(true).notNull(),
  createdAt:    timestamp('created_at').defaultNow().notNull(),
}, (t) => [
  index('idx_audit_tmpl_items_tmpl').on(t.templateId),
])

// ─── audit_runs — a single 5S audit execution ─────────────────────────────────
export const auditRuns = mysqlTable('audit_runs', {
  id:           bigint('id', { mode: 'number' }).unsigned().autoincrement().primaryKey(),
  tenantId:     int('tenant_id').unsigned().notNull(),
  templateId:   int('template_id').unsigned().notNull(),
  areaId:       int('area_id').unsigned(),
  statusId:     int('status_id').unsigned().notNull(),
  assignedTo:   int('assigned_to').unsigned().notNull(), // auditor
  createdBy:    int('created_by').unsigned().notNull(),
  updatedBy:    int('updated_by').unsigned(),
  scheduledAt:  timestamp('scheduled_at'),
  conductedAt:  timestamp('conducted_at'),
  totalScore:   int('total_score').unsigned(),
  maxScore:     int('max_score').unsigned(),
  notes:        text('notes'),
  createdAt:    timestamp('created_at').defaultNow().notNull(),
  updatedAt:    timestamp('updated_at').defaultNow().onUpdateNow().notNull(),
  archivedAt:   timestamp('archived_at'),
  archivedBy:   int('archived_by').unsigned(),
}, (t) => [
  index('idx_audit_runs_tenant').on(t.tenantId),
  index('idx_audit_runs_template').on(t.templateId),
  index('idx_audit_runs_area').on(t.tenantId, t.areaId),
])

// ─── audit_run_items — scored answers for each checklist item ─────────────────
export const auditRunItems = mysqlTable('audit_run_items', {
  id:             bigint('id', { mode: 'number' }).unsigned().autoincrement().primaryKey(),
  runId:          bigint('run_id', { mode: 'number' }).unsigned().notNull(),
  templateItemId: int('template_item_id').unsigned().notNull(),
  score:          int('score').unsigned(),
  note:           text('note'),
  photoUrl:       varchar('photo_url', { length: 512 }),
  createdAt:      timestamp('created_at').defaultNow().notNull(),
  updatedAt:      timestamp('updated_at').defaultNow().onUpdateNow().notNull(),
}, (t) => [
  index('idx_audit_run_items_run').on(t.runId),
])

// ─── vsm_maps — value stream maps ─────────────────────────────────────────────
export const vsmMaps = mysqlTable('vsm_maps', {
  id:          bigint('id', { mode: 'number' }).unsigned().autoincrement().primaryKey(),
  tenantId:    int('tenant_id').unsigned().notNull(),
  name:        varchar('name', { length: 255 }).notNull(),
  description: text('description'),
  areaId:      int('area_id').unsigned(),
  // state: 'current' | 'future' — FK to lkp
  stateId:     int('state_id').unsigned().notNull(),
  assignedTo:  int('assigned_to').unsigned().notNull(),
  createdBy:   int('created_by').unsigned().notNull(),
  updatedBy:   int('updated_by').unsigned(),
  createdAt:   timestamp('created_at').defaultNow().notNull(),
  updatedAt:   timestamp('updated_at').defaultNow().onUpdateNow().notNull(),
  archivedAt:  timestamp('archived_at'),
  archivedBy:  int('archived_by').unsigned(),
}, (t) => [
  index('idx_vsm_tenant').on(t.tenantId),
])

// ─── vsm_nodes — process steps in a VSM ───────────────────────────────────────
export const vsmNodes = mysqlTable('vsm_nodes', {
  id:           int('id').unsigned().autoincrement().primaryKey(),
  mapId:        bigint('map_id', { mode: 'number' }).unsigned().notNull(),
  nodeTypeId:   int('node_type_id').unsigned().notNull(), // lkp_vsm_node_type
  label:        varchar('label', { length: 255 }).notNull(),
  positionX:    int('position_x').notNull(),
  positionY:    int('position_y').notNull(),
  cycleTime:    varchar('cycle_time', { length: 64 }),
  leadTime:     varchar('lead_time', { length: 64 }),
  inventory:    varchar('inventory', { length: 64 }),
  operators:    int('operators').unsigned(),
  metadata:     json('metadata'), // additional step-specific data
  createdAt:    timestamp('created_at').defaultNow().notNull(),
  updatedAt:    timestamp('updated_at').defaultNow().onUpdateNow().notNull(),
}, (t) => [
  index('idx_vsm_nodes_map').on(t.mapId),
])

// ─── vsm_edges — connections between VSM nodes ────────────────────────────────
export const vsmEdges = mysqlTable('vsm_edges', {
  id:          int('id').unsigned().autoincrement().primaryKey(),
  mapId:       bigint('map_id', { mode: 'number' }).unsigned().notNull(),
  sourceId:    int('source_id').unsigned().notNull(),
  targetId:    int('target_id').unsigned().notNull(),
  edgeTypeId:  int('edge_type_id').unsigned(), // lkp_vsm_edge_type (push/pull/etc.)
  label:       varchar('label', { length: 128 }),
  createdAt:   timestamp('created_at').defaultNow().notNull(),
}, (t) => [
  index('idx_vsm_edges_map').on(t.mapId),
])

// ─── lkp_s_pillar — 5S pillars lookup ────────────────────────────────────────
export const lkpSPillar = mysqlTable('lkp_s_pillar', {
  id:          int('id').unsigned().autoincrement().primaryKey(),
  code:        varchar('code', { length: 32 }).notNull().unique(),
  label:       varchar('label', { length: 128 }).notNull(),
  description: text('description'),
  sortOrder:   int('sort_order').unsigned().default(0).notNull(),
  isSystem:    boolean('is_system').default(true).notNull(),
  createdAt:   timestamp('created_at').defaultNow().notNull(),
})

// ─── lkp_vsm_node_type — VSM node types ──────────────────────────────────────
export const lkpVsmNodeType = mysqlTable('lkp_vsm_node_type', {
  id:          int('id').unsigned().autoincrement().primaryKey(),
  code:        varchar('code', { length: 64 }).notNull().unique(),
  label:       varchar('label', { length: 128 }).notNull(),
  icon:        varchar('icon', { length: 64 }),
  sortOrder:   int('sort_order').unsigned().default(0).notNull(),
  isSystem:    boolean('is_system').default(true).notNull(),
  createdAt:   timestamp('created_at').defaultNow().notNull(),
})

// ─── lkp_vsm_map_state — current vs future state ─────────────────────────────
export const lkpVsmMapState = mysqlTable('lkp_vsm_map_state', {
  id:          int('id').unsigned().autoincrement().primaryKey(),
  code:        varchar('code', { length: 32 }).notNull().unique(),
  label:       varchar('label', { length: 128 }).notNull(),
  sortOrder:   int('sort_order').unsigned().default(0).notNull(),
  isSystem:    boolean('is_system').default(true).notNull(),
  createdAt:   timestamp('created_at').defaultNow().notNull(),
})
