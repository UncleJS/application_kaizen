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
  rejected:     ['submitted'],
  on_hold:      ['submitted', 'in_progress', 'rejected'],
}

export const ACTION_STATUS_TRANSITIONS: Record<string, string[]> = {
  not_started: ['in_progress', 'cancelled'],
  in_progress: ['blocked', 'complete', 'cancelled'],
  blocked:     ['in_progress', 'cancelled'],
  complete:    [],
  cancelled:   [],
}

// ─── Audit log action types ────────────────────────────────────────────────────
export const AUDIT_ACTION = {
  INSERT:        'INSERT',
  UPDATE:        'UPDATE',
  DELETE:        'DELETE',
  STATUS_CHANGE: 'STATUS_CHANGE',
  RESTORE:       'RESTORE',
  ASSIGN:        'ASSIGN',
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
  iat:          number
  exp:          number
}
