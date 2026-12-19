// ─── Status codes ─────────────────────────────────────────────────────────────
export const ITEM_STATUS = {
  DRAFT:        'draft',
  SUBMITTED:    'submitted',
  UNDER_REVIEW: 'under_review',
  ACCEPTED:     'accepted',
  IN_PROGRESS:  'in_progress',
  VERIFIED:     'verified',
  CLOSED:       'closed',
  REJECTED:     'rejected',
  ON_HOLD:      'on_hold',
} as const

export const ACTION_STATUS = {
  NOT_STARTED: 'not_started',
  IN_PROGRESS: 'in_progress',
  BLOCKED:     'blocked',
  COMPLETE:    'complete',
  CANCELLED:   'cancelled',
} as const

export const RCA_STATUS = {
  DRAFT:     'draft',
  IN_REVIEW: 'in_review',
  APPROVED:  'approved',
  CLOSED:    'closed',
} as const

// ─── Status transitions — enforced at application layer, not DB ───────────────
export const ITEM_STATUS_TRANSITIONS: Record<string, string[]> = {
  draft:        ['submitted', 'rejected'],
  submitted:    ['under_review', 'rejected', 'on_hold'],
  under_review: ['accepted', 'rejected', 'on_hold'],
  accepted:     ['in_progress', 'on_hold', 'rejected'],
  in_progress:  ['verified', 'on_hold'],
  verified:     ['closed', 'in_progress'],
  closed:       [],
  // A rejected item can be resubmitted, or closed for good.
  rejected:     ['submitted', 'closed'],
  on_hold:      ['submitted', 'in_progress', 'rejected'],
}

export const ACTION_STATUS_TRANSITIONS: Record<string, string[]> = {
  not_started: ['in_progress', 'cancelled'],
  in_progress: ['blocked', 'complete', 'cancelled'],
  blocked:     ['in_progress', 'cancelled'],
  complete:    [],
  cancelled:   [],
}

// The only status a new record may be created in. Every later status goes
// through the status-transition endpoint, so its rules and dates apply.
export const ITEM_INITIAL_STATUS   = ITEM_STATUS.DRAFT
export const ACTION_INITIAL_STATUS = ACTION_STATUS.NOT_STARTED

// Statuses in which a past due date no longer counts as overdue.
export const ACTION_DONE_STATUSES: readonly string[] = [ACTION_STATUS.COMPLETE, ACTION_STATUS.CANCELLED]
export const ITEM_DONE_STATUSES:   readonly string[] = [ITEM_STATUS.CLOSED, ITEM_STATUS.REJECTED]

// RCA: draft → in_review → approved → closed. A reviewer can send a record
// back (in_review → draft, approved → in_review) and a closed RCA can be
// reopened for review.
export const RCA_STATUS_TRANSITIONS: Record<string, string[]> = {
  draft:     ['in_review'],
  in_review: ['draft', 'approved'],
  approved:  ['in_review', 'closed'],
  closed:    ['in_review'],
}

// Statuses a record may start in. Later statuses are reached through the
// transitions above (RCA) or through edit / sign-off (A3).
export const RCA_INITIAL_STATUSES: readonly string[] = ['draft']
export const A3_INITIAL_STATUSES:  readonly string[] = ['draft', 'in_review']

// Statuses only a manager (or above) may move a record into.
export const RCA_MANAGER_STATUSES: readonly string[] = ['approved', 'closed']
export const A3_MANAGER_STATUSES:  readonly string[] = ['approved', 'closed']

// 5S audit runs: a completed run is final (it can no longer be re-scored).
export const AUDIT_RUN_STATUS_TRANSITIONS: Record<string, string[]> = {
  scheduled:   ['in_progress', 'complete'],
  in_progress: ['complete'],
  complete:    [],
}

// ─── Audit log action types ────────────────────────────────────────────────────
export const AUDIT_ACTION = {
  INSERT:        'INSERT',
  UPDATE:        'UPDATE',
  DELETE:        'DELETE',
  STATUS_CHANGE: 'STATUS_CHANGE',
  RESTORE:       'RESTORE',
  ASSIGN:        'ASSIGN',
  APPROVE:       'APPROVE',
  UNAPPROVE:     'UNAPPROVE',
  VERIFY:        'VERIFY',
  UNVERIFY:      'UNVERIFY',
} as const

// ─── Role codes ────────────────────────────────────────────────────────────────
export const ROLE = {
  SUPER_ADMIN: 'super_admin',
  ADMIN:       'admin',
  MANAGER:     'manager',
  CONTRIBUTOR: 'contributor',
  VIEWER:      'viewer',
} as const

// ─── Three Ms ─────────────────────────────────────────────────────────────────
export const THREE_M = {
  MUDA: 'muda',
  MURI: 'muri',
  MURA: 'mura',
} as const

// ─── Entity types (for audit_log.entity_type) ─────────────────────────────────
export const ENTITY_TYPE = {
  ITEM:             'item',
  ACTION:           'action',
  RCA:              'rca',
  BENEFIT:          'benefit',
  WASTE_OBSERVATION:'waste_observation',
  KAIZEN_EVENT:     'kaizen_event',
  A3_REPORT:        'a3_report',
  KPI:              'kpi',
  KPI_ENTRY:        'kpi_entry',
  AUDIT_RUN:        'audit_run',
  VSM_MAP:          'vsm_map',
  TENANT:           'tenant',
  USER:             'user',
  PROCESS_AREA:     'process_area',
  TEAM:             'team',
  LOOKUP:           'lookup',
  AUDIT_TEMPLATE:   'audit_template',
} as const

// ─── Pagination ────────────────────────────────────────────────────────────────
export const DEFAULT_PAGE_SIZE = 25
export const MAX_PAGE_SIZE     = 100

// ─── Common API response shapes ───────────────────────────────────────────────
export type ApiSuccess<T> = {
  success: true
  data: T
}

export type ApiError = {
  success: false
  error: {
    code:    string
    message: string
    details?: unknown
  }
}

export type ApiResponse<T> = ApiSuccess<T> | ApiError

export type PaginatedResponse<T> = {
  data:       T[]
  pagination: {
    page:       number
    pageSize:   number
    total:      number
    totalPages: number
  }
}

// ─── API error codes ──────────────────────────────────────────────────────────
// Stable string codes that frontend code can switch on without string-matching
// human-readable messages. Add new entries here when introducing a new error;
// do not invent codes inline in route handlers.
export const ERROR_CODE = {
  // Generic / HTTP
  UNAUTHORIZED:           'UNAUTHORIZED',
  FORBIDDEN:              'FORBIDDEN',
  NOT_FOUND:              'NOT_FOUND',
  CONFLICT:               'CONFLICT',
  STALE_WRITE:            'STALE_WRITE',
  STALE_STATUS:           'STALE_STATUS',
  EMPTY_UPDATE:           'EMPTY_UPDATE',
  CSRF:                   'CSRF',
  QUOTA_EXCEEDED:         'QUOTA_EXCEEDED',
  VALIDATION_ERROR:       'VALIDATION_ERROR',
  RATE_LIMITED:           'RATE_LIMITED',
  INTERNAL:               'INTERNAL',
  REQUEST_ERROR:          'REQUEST_ERROR',
  // Auth
  INVALID_CREDENTIALS:    'INVALID_CREDENTIALS',
  INVALID_PASSWORD:       'INVALID_PASSWORD',
  MISSING_CURRENT_PASSWORD: 'MISSING_CURRENT_PASSWORD',
  ALREADY_EXISTS:         'ALREADY_EXISTS',
  EMAIL_CONFLICT:         'EMAIL_CONFLICT',
  // Lifecycle
  ARCHIVED:               'ARCHIVED',
  STATUS_MISMATCH:        'STATUS_MISMATCH',
  INVALID_TRANSITION:     'INVALID_TRANSITION',
  // Foreign-key / tenant validation
  INVALID_TENANT:         'INVALID_TENANT',
  INVALID_ASSIGNEE:       'INVALID_ASSIGNEE',
  INVALID_APPROVER:       'INVALID_APPROVER',
  INVALID_VERIFIER:       'INVALID_VERIFIER',
  INVALID_LEADER:         'INVALID_LEADER',
  INVALID_AREA:           'INVALID_AREA',
  INVALID_PARENT_AREA:    'INVALID_PARENT_AREA',
  PARENT_CYCLE:           'PARENT_CYCLE',
  INVALID_URL:            'INVALID_URL',
  INVALID_NUMBER:         'INVALID_NUMBER',
  RUN_COMPLETE:           'RUN_COMPLETE',
  MISSING_SCORES:         'MISSING_SCORES',
  SELF_LOCKOUT:           'SELF_LOCKOUT',
  INVALID_TEAM:           'INVALID_TEAM',
  INVALID_ROLE:           'INVALID_ROLE',
  INVALID_STATUS:         'INVALID_STATUS',
  INVALID_PRIORITY:       'INVALID_PRIORITY',
  INVALID_IMPACT:         'INVALID_IMPACT',
  INVALID_LIKELIHOOD:     'INVALID_LIKELIHOOD',
  INVALID_CATEGORY:       'INVALID_CATEGORY',
  INVALID_ITEM:           'INVALID_ITEM',
  INVALID_ITEM_TYPE:      'INVALID_ITEM_TYPE',
  INVALID_TEMPLATE:       'INVALID_TEMPLATE',
  NO_TEMPLATE_ITEMS:      'NO_TEMPLATE_ITEMS',
} as const

export type ErrorCode = typeof ERROR_CODE[keyof typeof ERROR_CODE]

// ─── Audit log shapes ─────────────────────────────────────────────────────────
// Free-form context that accompanies a writeAudit() call. Each field maps
// directly to an audit_log column (note → note, ipAddress → ip_address,
// userAgent → user_agent, sessionId → session_id). `reason` is a convenience
// alias for `note` that reads better at call sites.
export interface AuditMeta {
  note?:      string
  reason?:    string
  ipAddress?: string
  userAgent?: string
  sessionId?: string
}

// ─── JWT payload ──────────────────────────────────────────────────────────────
export type JwtPayload = {
  sub:          number   // user id
  jti:          string   // token id for revocation
  email:        string
  tenantId:     number
  tenantName:   string
  roleCode:     string
  firstName:    string
  lastName:     string
  isSuperAdmin: boolean
  tokenVersion: number
  iat:          number
  exp:          number
}
