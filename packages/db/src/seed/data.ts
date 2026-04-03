// Seed data for all lookup tables.
// Rows with is_system = true are shipped defaults.
// tenant_id = null means globally shared across all tenants.

export const seedLkpItemType = [
  { code: 'improvement_idea', label: 'Improvement Idea', sortOrder: 1, isSystem: true },
  { code: 'problem',          label: 'Problem / Defect',  sortOrder: 2, isSystem: true },
  { code: 'incident',         label: 'Incident',          sortOrder: 3, isSystem: true },
  { code: 'near_miss',        label: 'Near Miss',         sortOrder: 4, isSystem: true },
  { code: 'kaizen_event',     label: 'Kaizen Event',      sortOrder: 5, isSystem: true },
  { code: 'suggestion',       label: 'Suggestion',        sortOrder: 6, isSystem: true },
  { code: 'project',          label: 'Improvement Project', sortOrder: 7, isSystem: true },
]

export const seedLkpCategory = [
  { code: 'quality',      label: 'Quality',           sortOrder: 1, isSystem: true },
  { code: 'safety',       label: 'Safety',            sortOrder: 2, isSystem: true },
  { code: 'delivery',     label: 'Delivery',          sortOrder: 3, isSystem: true },
  { code: 'cost',         label: 'Cost',              sortOrder: 4, isSystem: true },
  { code: 'people',       label: 'People / Morale',   sortOrder: 5, isSystem: true },
  { code: 'environment',  label: 'Environment',       sortOrder: 6, isSystem: true },
  { code: 'compliance',   label: 'Compliance',        sortOrder: 7, isSystem: true },
  { code: 'capacity',     label: 'Capacity',          sortOrder: 8, isSystem: true },
  { code: 'process',      label: 'Process Design',    sortOrder: 9, isSystem: true },
]

export const seedLkpStatus = [
  // entity_type = 'item'
  { entityType: 'item', code: 'draft',        label: 'Draft',        color: '#6b7280', sortOrder: 1 },
  { entityType: 'item', code: 'submitted',    label: 'Submitted',    color: '#3b82f6', sortOrder: 2 },
  { entityType: 'item', code: 'under_review', label: 'Under Review', color: '#8b5cf6', sortOrder: 3 },
  { entityType: 'item', code: 'accepted',     label: 'Accepted',     color: '#06b6d4', sortOrder: 4 },
  { entityType: 'item', code: 'in_progress',  label: 'In Progress',  color: '#f59e0b', sortOrder: 5 },
  { entityType: 'item', code: 'verified',     label: 'Verified',     color: '#10b981', sortOrder: 6 },
  { entityType: 'item', code: 'closed',       label: 'Closed',       color: '#22c55e', sortOrder: 7 },
  { entityType: 'item', code: 'rejected',     label: 'Rejected',     color: '#ef4444', sortOrder: 8 },
  { entityType: 'item', code: 'on_hold',      label: 'On Hold',      color: '#f97316', sortOrder: 9 },
  // entity_type = 'action'
  { entityType: 'action', code: 'not_started', label: 'Not Started', color: '#6b7280', sortOrder: 1 },
  { entityType: 'action', code: 'in_progress', label: 'In Progress', color: '#f59e0b', sortOrder: 2 },
  { entityType: 'action', code: 'blocked',     label: 'Blocked',     color: '#ef4444', sortOrder: 3 },
  { entityType: 'action', code: 'complete',    label: 'Complete',    color: '#22c55e', sortOrder: 4 },
  { entityType: 'action', code: 'cancelled',   label: 'Cancelled',   color: '#6b7280', sortOrder: 5 },
  // entity_type = 'rca'
  { entityType: 'rca', code: 'draft',     label: 'Draft',     color: '#6b7280', sortOrder: 1 },
  { entityType: 'rca', code: 'in_review', label: 'In Review', color: '#8b5cf6', sortOrder: 2 },
  { entityType: 'rca', code: 'approved',  label: 'Approved',  color: '#10b981', sortOrder: 3 },
  { entityType: 'rca', code: 'closed',    label: 'Closed',    color: '#22c55e', sortOrder: 4 },
  // entity_type = 'audit'
  { entityType: 'audit', code: 'scheduled',  label: 'Scheduled',  color: '#3b82f6', sortOrder: 1 },
  { entityType: 'audit', code: 'in_progress', label: 'In Progress', color: '#f59e0b', sortOrder: 2 },
  { entityType: 'audit', code: 'complete',   label: 'Complete',   color: '#22c55e', sortOrder: 3 },
  // entity_type = 'audit_run'
  { entityType: 'audit_run', code: 'scheduled',   label: 'Scheduled',   color: '#3b82f6', sortOrder: 1 },
  { entityType: 'audit_run', code: 'in_progress', label: 'In Progress', color: '#f59e0b', sortOrder: 2 },
  { entityType: 'audit_run', code: 'complete',    label: 'Complete',    color: '#22c55e', sortOrder: 3 },
  // entity_type = 'kaizen_event'
  { entityType: 'kaizen_event', code: 'planned',     label: 'Planned',     color: '#3b82f6', sortOrder: 1 },
  { entityType: 'kaizen_event', code: 'in_progress', label: 'In Progress', color: '#f59e0b', sortOrder: 2 },
  { entityType: 'kaizen_event', code: 'complete',    label: 'Complete',    color: '#22c55e', sortOrder: 3 },
  { entityType: 'kaizen_event', code: 'cancelled',   label: 'Cancelled',   color: '#6b7280', sortOrder: 4 },
  // entity_type = 'a3'
  { entityType: 'a3', code: 'draft',    label: 'Draft',    color: '#6b7280', sortOrder: 1 },
  { entityType: 'a3', code: 'in_review', label: 'In Review', color: '#8b5cf6', sortOrder: 2 },
  { entityType: 'a3', code: 'approved', label: 'Approved', color: '#10b981', sortOrder: 3 },
  { entityType: 'a3', code: 'closed',   label: 'Closed',   color: '#22c55e', sortOrder: 4 },
]

export const seedLkpPriority = [
  { code: 'critical', label: 'Critical', color: '#ef4444', sortOrder: 1 },
  { code: 'high',     label: 'High',     color: '#f97316', sortOrder: 2 },
  { code: 'medium',   label: 'Medium',   color: '#eab308', sortOrder: 3 },
  { code: 'low',      label: 'Low',      color: '#22c55e', sortOrder: 4 },
]

export const seedLkpImpact = [
  { code: 'negligible',  label: 'Negligible',  sortOrder: 1 },
  { code: 'minor',       label: 'Minor',       sortOrder: 2 },
  { code: 'moderate',    label: 'Moderate',    sortOrder: 3 },
  { code: 'significant', label: 'Significant', sortOrder: 4 },
  { code: 'major',       label: 'Major',       sortOrder: 5 },
  { code: 'critical',    label: 'Critical',    sortOrder: 6 },
]

export const seedLkpLikelihood = [
  { code: 'rare',          label: 'Rare',          sortOrder: 1 },
  { code: 'unlikely',      label: 'Unlikely',      sortOrder: 2 },
  { code: 'possible',      label: 'Possible',      sortOrder: 3 },
  { code: 'likely',        label: 'Likely',        sortOrder: 4 },
  { code: 'almost_certain', label: 'Almost Certain', sortOrder: 5 },
]

export const seedLkpRcaMethod = [
  { code: 'five_why',   label: '5-Why',                  sortOrder: 1, isSystem: true },
  { code: 'ishikawa',   label: 'Ishikawa / Fishbone',     sortOrder: 2, isSystem: true },
  { code: 'fault_tree', label: 'Fault Tree Analysis',     sortOrder: 3, isSystem: true },
  { code: 'eight_d',    label: '8D',                     sortOrder: 4, isSystem: true },
  { code: 'pareto',     label: 'Pareto Analysis',         sortOrder: 5, isSystem: true },
  { code: 'fmea',       label: 'FMEA',                   sortOrder: 6, isSystem: true },
  { code: 'simple',     label: 'Simple (direct cause)',   sortOrder: 7, isSystem: true },
]

export const seedLkpRcaCategory = [
  { code: 'process',     label: 'Process / Method',   sortOrder: 1, isSystem: true },
  { code: 'people',      label: 'People / Training',  sortOrder: 2, isSystem: true },
  { code: 'equipment',   label: 'Equipment / Machine', sortOrder: 3, isSystem: true },
  { code: 'material',    label: 'Material / Input',   sortOrder: 4, isSystem: true },
  { code: 'environment', label: 'Environment',        sortOrder: 5, isSystem: true },
  { code: 'measurement', label: 'Measurement / Data', sortOrder: 6, isSystem: true },
  { code: 'management',  label: 'Management / System', sortOrder: 7, isSystem: true },
]

export const seedLkpBenefitType = [
  { code: 'cost_saving',         label: 'Cost Saving',           unitExamples: '$/year, €/month',          sortOrder: 1, isSystem: true },
  { code: 'time_saving',         label: 'Time Saving',           unitExamples: 'hrs/week, mins/cycle',      sortOrder: 2, isSystem: true },
  { code: 'quality_improvement', label: 'Quality Improvement',   unitExamples: 'defects/1000, % reject',    sortOrder: 3, isSystem: true },
  { code: 'safety_improvement',  label: 'Safety Improvement',    unitExamples: 'incidents/year',            sortOrder: 4, isSystem: true },
  { code: 'capacity_increase',   label: 'Capacity Increase',     unitExamples: 'units/hr, % OEE',           sortOrder: 5, isSystem: true },
  { code: 'waste_reduction',     label: 'Waste Reduction',       unitExamples: 'kg/month, % scrap',         sortOrder: 6, isSystem: true },
  { code: 'compliance',          label: 'Compliance / Risk',     unitExamples: 'audit score, findings',     sortOrder: 7, isSystem: true },
  { code: 'morale',              label: 'People / Morale',       unitExamples: 'survey score',              sortOrder: 8, isSystem: true },
  { code: 'other',               label: 'Other',                 unitExamples: '',                          sortOrder: 9, isSystem: true },
]

export const seedLkpWasteType = [
  // Muda — 8 DOWNTIME wastes
  { code: 'defects',              label: 'Defects',               threeM: 'muda', color: '#ef4444', sortOrder: 1 },
  { code: 'overproduction',       label: 'Overproduction',        threeM: 'muda', color: '#ef4444', sortOrder: 2 },
  { code: 'waiting',              label: 'Waiting',               threeM: 'muda', color: '#ef4444', sortOrder: 3 },
  { code: 'non_utilised_talent',  label: 'Non-utilised Talent',   threeM: 'muda', color: '#ef4444', sortOrder: 4 },
  { code: 'transport',            label: 'Transport',             threeM: 'muda', color: '#ef4444', sortOrder: 5 },
  { code: 'inventory',            label: 'Inventory',             threeM: 'muda', color: '#ef4444', sortOrder: 6 },
  { code: 'motion',               label: 'Motion',                threeM: 'muda', color: '#ef4444', sortOrder: 7 },
  { code: 'over_processing',      label: 'Over-processing',       threeM: 'muda', color: '#ef4444', sortOrder: 8 },
  // Muri
  { code: 'overburden',           label: 'Overburden (Muri)',     threeM: 'muri', color: '#f97316', sortOrder: 9 },
  // Mura
  { code: 'unevenness',           label: 'Unevenness (Mura)',     threeM: 'mura', color: '#eab308', sortOrder: 10 },
]

export const seedLkpRole = [
  { code: 'super_admin',  label: 'Super Admin',  sortOrder: 1 },
  { code: 'admin',        label: 'Admin',        sortOrder: 2 },
  { code: 'manager',      label: 'Manager',      sortOrder: 3 },
  { code: 'contributor',  label: 'Contributor',  sortOrder: 4 },
  { code: 'viewer',       label: 'Viewer',       sortOrder: 5 },
]

export const seedLkpSPillar = [
  { code: 'sort',         label: 'Sort (Seiri)',              sortOrder: 1 },
  { code: 'set',          label: 'Set in Order (Seiton)',     sortOrder: 2 },
  { code: 'shine',        label: 'Shine (Seiso)',             sortOrder: 3 },
  { code: 'standardise',  label: 'Standardise (Seiketsu)',   sortOrder: 4 },
  { code: 'sustain',      label: 'Sustain (Shitsuke)',        sortOrder: 5 },
]

// shape values: rect | triangle | burst | databox | external | timeline
export const seedLkpVsmNodeType = [
  { code: 'process',      label: 'Process Step',       icon: 'square',   shape: 'rect',     sortOrder: 1 },
  { code: 'inventory',    label: 'Inventory / Buffer', icon: 'triangle', shape: 'triangle', sortOrder: 2 },
  { code: 'supplier',     label: 'Supplier',           icon: 'factory',  shape: 'external', sortOrder: 3 },
  { code: 'customer',     label: 'Customer',           icon: 'user',     shape: 'external', sortOrder: 4 },
  { code: 'kaizen_burst', label: 'Kaizen Burst',       icon: 'zap',      shape: 'burst',    sortOrder: 5 },
  { code: 'data_box',     label: 'Data Box',           icon: 'table',    shape: 'databox',  sortOrder: 6 },
  { code: 'timeline',     label: 'Timeline',           icon: 'clock',    shape: 'timeline', sortOrder: 7 },
]

// lineStyle values: solid-arrow | hollow-arrow | dashed | zigzag
export const seedLkpVsmEdgeType = [
  { code: 'push',          label: 'Push Arrow',         lineStyle: 'solid-arrow',  sortOrder: 1 },
  { code: 'pull',          label: 'Pull / Kanban',      lineStyle: 'hollow-arrow', sortOrder: 2 },
  { code: 'info_flow',     label: 'Information Flow',   lineStyle: 'dashed',       sortOrder: 3 },
  { code: 'manual_info',   label: 'Manual Info Flow',   lineStyle: 'zigzag',       sortOrder: 4 },
]

export const seedLkpVsmMapState = [
  { code: 'current', label: 'Current State', sortOrder: 1 },
  { code: 'future',  label: 'Future State',  sortOrder: 2 },
]
