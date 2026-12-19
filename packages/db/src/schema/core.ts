import { int, varchar, text, boolean, timestamp, bigint, json, mysqlTable, index, unique, uniqueIndex } from 'drizzle-orm/mysql-core'
import { utcNow, utcNowMs } from './utc'
import { tenants, users, teams, processAreas } from './tenants'
import { items } from './items'
import { lkpStatus } from './lookups'

// ─── audit_log — generic immutable row-level audit log ───────────────────────
// Covers ALL entities. Written at application layer only.
// No UPDATE or DELETE ever runs against this table.
// Indexed for: entity lookup, user history, time-based queries.
// ─────────────────────────────────────────────────────────────────────────────
export const auditLog = mysqlTable('audit_log', {
  id:         bigint('id', { mode: 'number' }).autoincrement().primaryKey(),
  tenantId:   int('tenant_id').notNull().references(() => tenants.id),

  // What was changed
  entityType: varchar('entity_type', { length: 64 }).notNull(),  // e.g. 'item', 'action', 'rca'
  entityId:   bigint('entity_id', { mode: 'number' }).notNull(),

  // What happened — plain string, not ENUM
  // Values: INSERT | UPDATE | DELETE | STATUS_CHANGE | RESTORE | ASSIGN | VIEW
  action:     varchar('action', { length: 32 }).notNull(),

  // Who did it
  changedBy:  int('changed_by').notNull().references(() => users.id),
  changedAt:  timestamp('changed_at_UTC', { mode: 'date', fsp: 3 }).default(utcNowMs).notNull(),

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
}, (t) => ({
  idxAuditEntity: index('idx_audit_entity').on(t.tenantId, t.entityType, t.entityId, t.changedAt),
  idxAuditUser:   index('idx_audit_user').on(t.tenantId, t.changedBy, t.changedAt),
  idxAuditTime:   index('idx_audit_time').on(t.tenantId, t.changedAt),
  idxAuditAction: index('idx_audit_action').on(t.tenantId, t.action, t.changedAt),
}))

// ─── revoked_tokens — JWT denylist for real logout / revocation ───────────────
// Archive-only policy: rows are never hard-deleted.
export const revokedTokens = mysqlTable('revoked_tokens', {
  id:         bigint('id', { mode: 'number' }).autoincrement().primaryKey(),
  jti:        varchar('jti', { length: 128 }).notNull(),
  userId:     int('user_id').notNull().references(() => users.id),
  tenantId:   int('tenant_id').notNull().references(() => tenants.id),
  expiresAt:  timestamp('expires_at_UTC').notNull(),
  revokedAt:  timestamp('revoked_at_UTC').default(utcNow).notNull(),
  reason:     varchar('reason', { length: 64 }),
  createdAt:  timestamp('created_at_UTC').default(utcNow).notNull(),
  archivedAt: timestamp('archived_at_UTC'),
  archivedBy: int('archived_by'),
}, (t) => ({
  uqRevokedTokensJti: unique('uq_revoked_tokens_jti').on(t.jti),
  idxRevokedTokensExp: index('idx_revoked_tokens_exp').on(t.expiresAt),
  idxRevokedTokensTenant: index('idx_revoked_tokens_tenant').on(t.tenantId, t.userId, t.revokedAt),
}))

// ─── kaizen_events — formal time-boxed improvement events ─────────────────────
export const kaizenEvents = mysqlTable('kaizen_events', {
  id:          bigint('id', { mode: 'number' }).autoincrement().primaryKey(),
  tenantId:    int('tenant_id').notNull().references(() => tenants.id),
  title:       varchar('title', { length: 512 }).notNull(),
  description: text('description'),
  areaId:      int('area_id').references(() => processAreas.id),
  teamId:      int('team_id').references(() => teams.id),
  statusId:    int('status_id').notNull().references(() => lkpStatus.id),
  assignedTo:  int('assigned_to').notNull().references(() => users.id), // event owner
  createdBy:   int('created_by').notNull().references(() => users.id),
  updatedBy:   int('updated_by').references(() => users.id),
  startDate:   timestamp('start_date_UTC'),
  endDate:     timestamp('end_date_UTC'),
  createdAt:   timestamp('created_at_UTC').default(utcNow).notNull(),
  updatedAt:   timestamp('updated_at_UTC').default(utcNow).onUpdateNow().notNull(),
  archivedAt:  timestamp('archived_at_UTC'),
  archivedBy:  int('archived_by').references(() => users.id),
}, (t) => ({
  idxKaizenEventsTenant:   index('idx_kaizen_events_tenant').on(t.tenantId),
  idxKaizenEventsAssigned: index('idx_kaizen_events_assigned').on(t.tenantId, t.assignedTo),
}))

// ─── kaizen_event_items — link table: events ↔ items ─────────────────────────
// Archive-only: DELETE /kaizen/:id/items/:itemId soft-archives the link row;
// reads filter `archived_at_UTC IS NULL`.
export const kaizenEventItems = mysqlTable('kaizen_event_items', {
  id:         int('id').autoincrement().primaryKey(),
  eventId:    bigint('event_id', { mode: 'number' }).notNull().references(() => kaizenEvents.id),
  itemId:     bigint('item_id', { mode: 'number' }).notNull().references(() => items.id),
  createdAt:  timestamp('created_at_UTC').default(utcNow).notNull(),
  archivedAt: timestamp('archived_at_UTC'),
  archivedBy: int('archived_by').references(() => users.id),
}, (t) => ({
  idxKeiEvent: index('idx_kei_event').on(t.eventId),
  idxKeiItem:  index('idx_kei_item').on(t.itemId),
}))

// ─── a3_reports — Toyota A3 problem-solving reports ──────────────────────────
export const a3Reports = mysqlTable('a3_reports', {
  id:                bigint('id', { mode: 'number' }).autoincrement().primaryKey(),
  tenantId:          int('tenant_id').notNull().references(() => tenants.id),
  itemId:            bigint('item_id', { mode: 'number' }).references(() => items.id),
  eventId:           bigint('event_id', { mode: 'number' }).references(() => kaizenEvents.id),
  title:             varchar('title', { length: 512 }).notNull(),
  statusId:          int('status_id').notNull().references(() => lkpStatus.id),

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
  assignedTo:        int('assigned_to').notNull().references(() => users.id),
  createdBy:         int('created_by').notNull().references(() => users.id),
  updatedBy:         int('updated_by').references(() => users.id),
  approvedBy:        int('approved_by').references(() => users.id),
  approvedAt:        timestamp('approved_at_UTC'),

  createdAt:         timestamp('created_at_UTC').default(utcNow).notNull(),
  updatedAt:         timestamp('updated_at_UTC').default(utcNow).onUpdateNow().notNull(),
  archivedAt:        timestamp('archived_at_UTC'),
  archivedBy:        int('archived_by').references(() => users.id),
}, (t) => ({
  idxA3Tenant: index('idx_a3_tenant').on(t.tenantId),
  idxA3Item:   index('idx_a3_item').on(t.itemId),
  idxA3Event:  index('idx_a3_event').on(t.eventId),
}))

// ─── kpis — key performance indicators per tenant/area ───────────────────────
export const kpis = mysqlTable('kpis', {
  id:           int('id').autoincrement().primaryKey(),
  tenantId:     int('tenant_id').notNull().references(() => tenants.id),
  areaId:       int('area_id').references(() => processAreas.id),
  teamId:       int('team_id').references(() => teams.id),
  name:         varchar('name', { length: 255 }).notNull(),
  description:  text('description'),
  unit:         varchar('unit', { length: 64 }),
  targetValue:  varchar('target_value', { length: 64 }),
  baselineValue: varchar('baseline_value', { length: 64 }),
  // direction: 'higher_better' | 'lower_better' — stored as FK or plain string
  direction:    varchar('direction', { length: 32 }).default('higher_better').notNull(),
  assignedTo:   int('assigned_to').notNull().references(() => users.id),
  createdBy:    int('created_by').notNull().references(() => users.id),
  updatedBy:    int('updated_by').references(() => users.id),
  isActive:     boolean('is_active').default(true).notNull(),
  createdAt:    timestamp('created_at_UTC').default(utcNow).notNull(),
  updatedAt:    timestamp('updated_at_UTC').default(utcNow).onUpdateNow().notNull(),
  archivedAt:   timestamp('archived_at_UTC'),
  archivedBy:   int('archived_by').references(() => users.id),
}, (t) => ({
  idxKpisTenant: index('idx_kpis_tenant').on(t.tenantId),
  idxKpisArea:   index('idx_kpis_area').on(t.tenantId, t.areaId),
}))

// ─── kpi_entries — data points for each KPI ──────────────────────────────────
export const kpiEntries = mysqlTable('kpi_entries', {
  id:          bigint('id', { mode: 'number' }).autoincrement().primaryKey(),
  kpiId:       int('kpi_id').notNull().references(() => kpis.id),
  tenantId:    int('tenant_id').notNull().references(() => tenants.id),
  value:       varchar('value', { length: 64 }).notNull(),
  note:        text('note'),
  recordedAt:  timestamp('recorded_at_UTC').notNull(),
  createdBy:   int('created_by').notNull().references(() => users.id),
  createdAt:   timestamp('created_at_UTC').default(utcNow).notNull(),
  updatedBy:   int('updated_by').references(() => users.id),
  updatedAt:   timestamp('updated_at_UTC').default(utcNow).onUpdateNow().notNull(), // migration 0017
  archivedAt:  timestamp('archived_at_UTC'),
  archivedBy:  int('archived_by').references(() => users.id), // migration 0017
}, (t) => ({
  idxKpiEntriesKpi:    index('idx_kpi_entries_kpi').on(t.kpiId, t.recordedAt),
  idxKpiEntriesTenant: index('idx_kpi_entries_tenant').on(t.tenantId, t.recordedAt),
}))

// ─── audit_templates — 5S audit templates ────────────────────────────────────
export const auditTemplates = mysqlTable('audit_templates', {
  id:          int('id').autoincrement().primaryKey(),
  tenantId:    int('tenant_id').notNull().references(() => tenants.id),
  name:        varchar('name', { length: 255 }).notNull(),
  description: text('description'),
  areaId:      int('area_id').references(() => processAreas.id),
  isActive:    boolean('is_active').default(true).notNull(),
  createdBy:   int('created_by').notNull().references(() => users.id),
  updatedBy:   int('updated_by').references(() => users.id),
  createdAt:   timestamp('created_at_UTC').default(utcNow).notNull(),
  updatedAt:   timestamp('updated_at_UTC').default(utcNow).onUpdateNow().notNull(),
  archivedAt:  timestamp('archived_at_UTC'),
  archivedBy:  int('archived_by').references(() => users.id),
}, (t) => ({
  idxAuditTmplTenant: index('idx_audit_tmpl_tenant').on(t.tenantId),
}))

// ─── audit_template_items — checklist items within a template ─────────────────
export const auditTemplateItems = mysqlTable('audit_template_items', {
  id:           int('id').autoincrement().primaryKey(),
  templateId:   int('template_id').notNull().references(() => auditTemplates.id),
  // s_pillar: 'sort' | 'set' | 'shine' | 'standardise' | 'sustain' — stored as FK to lkp
  sPillarId:    int('s_pillar_id').notNull().references(() => lkpSPillar.id),
  question:     text('question').notNull(),
  guidance:     text('guidance'),
  maxScore:     int('max_score').default(5).notNull(),
  sortOrder:    int('sort_order').default(0).notNull(),
  isActive:     boolean('is_active').default(true).notNull(),
  createdAt:    timestamp('created_at_UTC').default(utcNow).notNull(),
}, (t) => ({
  idxAuditTmplItemsTmpl: index('idx_audit_tmpl_items_tmpl').on(t.templateId),
}))

// ─── audit_runs — a single 5S audit execution ─────────────────────────────────
export const auditRuns = mysqlTable('audit_runs', {
  id:           bigint('id', { mode: 'number' }).autoincrement().primaryKey(),
  tenantId:     int('tenant_id').notNull().references(() => tenants.id),
  templateId:   int('template_id').notNull().references(() => auditTemplates.id),
  areaId:       int('area_id').references(() => processAreas.id),
  statusId:     int('status_id').notNull().references(() => lkpStatus.id),
  assignedTo:   int('assigned_to').notNull().references(() => users.id), // auditor
  createdBy:    int('created_by').notNull().references(() => users.id),
  updatedBy:    int('updated_by').references(() => users.id),
  scheduledAt:  timestamp('scheduled_at_UTC'),
  conductedAt:  timestamp('conducted_at_UTC'),
  totalScore:   int('total_score'),
  maxScore:     int('max_score'),
  notes:        text('notes'),
  createdAt:    timestamp('created_at_UTC').default(utcNow).notNull(),
  updatedAt:    timestamp('updated_at_UTC').default(utcNow).onUpdateNow().notNull(),
  archivedAt:   timestamp('archived_at_UTC'),
  archivedBy:   int('archived_by').references(() => users.id),
}, (t) => ({
  idxAuditRunsTenant:   index('idx_audit_runs_tenant').on(t.tenantId),
  idxAuditRunsTemplate: index('idx_audit_runs_template').on(t.templateId),
  idxAuditRunsArea:     index('idx_audit_runs_area').on(t.tenantId, t.areaId),
}))

// ─── audit_run_items — scored answers for each checklist item ─────────────────
export const auditRunItems = mysqlTable('audit_run_items', {
  id:             bigint('id', { mode: 'number' }).autoincrement().primaryKey(),
  runId:          bigint('run_id', { mode: 'number' }).notNull().references(() => auditRuns.id),
  templateItemId: int('template_item_id').notNull().references(() => auditTemplateItems.id),
  score:          int('score'),
  note:           text('note'),
  photoUrl:       varchar('photo_url', { length: 512 }),
  createdAt:      timestamp('created_at_UTC').default(utcNow).notNull(),
  updatedAt:      timestamp('updated_at_UTC').default(utcNow).onUpdateNow().notNull(),
}, (t) => ({
  idxAuditRunItemsRun: index('idx_audit_run_items_run').on(t.runId),
  // One row per checklist item per run; backfill relies on INSERT IGNORE against it.
  uqAuditRunItem:      uniqueIndex('uq_audit_run_items_run_item').on(t.runId, t.templateItemId),
}))

// ─── vsm_maps — value stream maps ─────────────────────────────────────────────
export const vsmMaps = mysqlTable('vsm_maps', {
  id:          bigint('id', { mode: 'number' }).autoincrement().primaryKey(),
  tenantId:    int('tenant_id').notNull().references(() => tenants.id),
  name:        varchar('name', { length: 255 }).notNull(),
  description: text('description'),
  areaId:      int('area_id').references(() => processAreas.id),
  // state: 'current' | 'future' — FK to lkp
  stateId:     int('state_id').notNull().references(() => lkpVsmMapState.id),
  assignedTo:  int('assigned_to').notNull().references(() => users.id),
  createdBy:   int('created_by').notNull().references(() => users.id),
  updatedBy:   int('updated_by').references(() => users.id),
  createdAt:   timestamp('created_at_UTC').default(utcNow).notNull(),
  updatedAt:   timestamp('updated_at_UTC').default(utcNow).onUpdateNow().notNull(),
  archivedAt:  timestamp('archived_at_UTC'),
  archivedBy:  int('archived_by').references(() => users.id),
}, (t) => ({
  idxVsmTenant: index('idx_vsm_tenant').on(t.tenantId),
}))

// ─── vsm_nodes — process steps in a VSM ───────────────────────────────────────
export const vsmNodes = mysqlTable('vsm_nodes', {
  id:           int('id').autoincrement().primaryKey(),
  mapId:        bigint('map_id', { mode: 'number' }).notNull().references(() => vsmMaps.id),
  nodeTypeId:   int('node_type_id').notNull().references(() => lkpVsmNodeType.id), // lkp_vsm_node_type
  label:        varchar('label', { length: 255 }).notNull(),
  positionX:    int('position_x').notNull(),
  positionY:    int('position_y').notNull(),
  cycleTime:    varchar('cycle_time', { length: 64 }),
  leadTime:     varchar('lead_time', { length: 64 }),
  inventory:    varchar('inventory', { length: 64 }),
  operators:    int('operators'),
  metadata:     json('metadata'), // additional step-specific data
  createdAt:    timestamp('created_at_UTC').default(utcNow).notNull(),
  updatedAt:    timestamp('updated_at_UTC').default(utcNow).onUpdateNow().notNull(),
  // A canvas save archives the previous nodes instead of deleting them.
  archivedAt:   timestamp('archived_at_UTC'),
  archivedBy:   int('archived_by').references(() => users.id),
}, (t) => ({
  idxVsmNodesMap: index('idx_vsm_nodes_map').on(t.mapId),
  idxVsmNodesMapActive: index('idx_vsm_nodes_map_active').on(t.mapId, t.archivedAt),
}))

// ─── vsm_edges — connections between VSM nodes ────────────────────────────────
export const vsmEdges = mysqlTable('vsm_edges', {
  id:          int('id').autoincrement().primaryKey(),
  mapId:       bigint('map_id', { mode: 'number' }).notNull().references(() => vsmMaps.id),
  sourceId:    int('source_id').notNull().references(() => vsmNodes.id),
  targetId:    int('target_id').notNull().references(() => vsmNodes.id),
  edgeTypeId:  int('edge_type_id').references(() => lkpVsmEdgeType.id), // lkp_vsm_edge_type (push/pull/etc.)
  label:       varchar('label', { length: 128 }),
  createdAt:   timestamp('created_at_UTC').default(utcNow).notNull(),
  // A canvas save archives the previous edges instead of deleting them.
  archivedAt:  timestamp('archived_at_UTC'),
  archivedBy:  int('archived_by').references(() => users.id),
}, (t) => ({
  idxVsmEdgesMap: index('idx_vsm_edges_map').on(t.mapId),
  idxVsmEdgesMapActive: index('idx_vsm_edges_map_active').on(t.mapId, t.archivedAt),
}))

// ─── lkp_s_pillar — 5S pillars lookup ────────────────────────────────────────
export const lkpSPillar = mysqlTable('lkp_s_pillar', {
  id:          int('id').autoincrement().primaryKey(),
  code:        varchar('code', { length: 32 }).notNull().unique(),
  label:       varchar('label', { length: 128 }).notNull(),
  description: text('description'),
  sortOrder:   int('sort_order').default(0).notNull(),
  isActive:    boolean('is_active').default(true).notNull(),
  isSystem:    boolean('is_system').default(true).notNull(),
  createdAt:   timestamp('created_at_UTC').default(utcNow).notNull(),
})

// ─── lkp_vsm_node_type — VSM node types ──────────────────────────────────────
export const lkpVsmNodeType = mysqlTable('lkp_vsm_node_type', {
  id:          int('id').autoincrement().primaryKey(),
  code:        varchar('code', { length: 64 }).notNull().unique(),
  label:       varchar('label', { length: 128 }).notNull(),
  icon:        varchar('icon', { length: 64 }),
  // shape drives the canvas renderer: rect | triangle | burst | databox | external | timeline
  shape:       varchar('shape', { length: 32 }).default('rect').notNull(),
  sortOrder:   int('sort_order').default(0).notNull(),
  isSystem:    boolean('is_system').default(true).notNull(),
  createdAt:   timestamp('created_at_UTC').default(utcNow).notNull(),
})

// ─── lkp_vsm_edge_type — VSM edge types (push / pull / info flow) ─────────────
export const lkpVsmEdgeType = mysqlTable('lkp_vsm_edge_type', {
  id:          int('id').autoincrement().primaryKey(),
  code:        varchar('code', { length: 64 }).notNull().unique(),
  label:       varchar('label', { length: 128 }).notNull(),
  // style hint for the renderer: solid-arrow | hollow-arrow | dashed | zigzag
  lineStyle:   varchar('line_style', { length: 32 }).default('solid-arrow').notNull(),
  sortOrder:   int('sort_order').default(0).notNull(),
  isSystem:    boolean('is_system').default(true).notNull(),
  createdAt:   timestamp('created_at_UTC').default(utcNow).notNull(),
})

// ─── lkp_vsm_map_state — current vs future state ─────────────────────────────
export const lkpVsmMapState = mysqlTable('lkp_vsm_map_state', {
  id:          int('id').autoincrement().primaryKey(),
  code:        varchar('code', { length: 32 }).notNull().unique(),
  label:       varchar('label', { length: 128 }).notNull(),
  sortOrder:   int('sort_order').default(0).notNull(),
  isSystem:    boolean('is_system').default(true).notNull(),
  createdAt:   timestamp('created_at_UTC').default(utcNow).notNull(),
})
