import { db } from './db'
import { auditLog } from '@kaizen/db'
import type { AUDIT_ACTION, ENTITY_TYPE, AuditMeta } from '@kaizen/shared'

// ─── Types ────────────────────────────────────────────────────────────────────

type AuditActionCode  = typeof AUDIT_ACTION[keyof typeof AUDIT_ACTION]
type EntityTypeCode   = typeof ENTITY_TYPE[keyof typeof ENTITY_TYPE]

export interface AuditParams {
  tenantId:   number
  entityType: EntityTypeCode
  entityId:   number
  action:     AuditActionCode
  actorId:    number
  /** Only the changed fields, shaped as { field: [oldValue, newValue] }. */
  diff?:      Record<string, unknown>
  /** Full row snapshots — opt in when full-row restore matters; usually null. */
  oldValues?: Record<string, unknown>
  newValues?: Record<string, unknown>
  meta?:      AuditMeta
}

// ─── writeAudit ───────────────────────────────────────────────────────────────
// INSERT-only — the audit log is immutable. Callers usually pass `diff`
// (compact, sufficient for change-history UIs). For sensitive entities where
// a full-row restore may be needed (tenants, users, financial benefits),
// callers can additionally pass `oldValues` + `newValues` to populate the
// dedicated snapshot columns. Both are optional; storage cost is opt-in.

export async function writeAudit(params: AuditParams): Promise<void> {
  const { tenantId, entityType, entityId, action, actorId, diff, oldValues, newValues, meta } = params
  const note = meta?.note ?? meta?.reason ?? null

  await db.insert(auditLog).values({
    tenantId,
    entityType,
    entityId,
    action,
    changedBy: actorId,
    diff:      diff      ?? null,
    oldValues: oldValues ?? null,
    newValues: newValues ?? null,
    note,
    ipAddress: meta?.ipAddress ?? null,
    userAgent: meta?.userAgent ?? null,
    sessionId: meta?.sessionId ?? null,
  })
}

// ─── buildDiff ────────────────────────────────────────────────────────────────
// Helper: given the old record and the new partial record, produce a diff object.
// Only includes fields that actually changed.
// Usage: buildDiff(existing, updates)
//
// Values are compared after normalising them, so an unchanged value is never
// logged as a change:
// - Dates compare by instant (a fresh Date object is never === the stored one)
//   and are stored in the diff as ISO 8601 strings.
// - An ISO date string compares equal to a Date for the same instant.
// - '' and null/undefined all mean "empty" (forms send '' for a blank field).

function normalizeDiffValue(value: unknown): unknown {
  if (value === undefined || value === null || value === '') return null
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value.toISOString()
  }
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(value)) {
    const parsed = new Date(value)
    if (!Number.isNaN(parsed.getTime())) return parsed.toISOString()
  }
  return value
}

export function buildDiff(
  before: Record<string, unknown>,
  after:  Record<string, unknown>,
): Record<string, [unknown, unknown]> {
  const diff: Record<string, [unknown, unknown]> = {}

  for (const key of Object.keys(after)) {
    // Skip undefined values in the update
    if (after[key] === undefined) continue

    const oldValue = normalizeDiffValue(before[key])
    const newValue = normalizeDiffValue(after[key])

    // Record changed fields as [before, after]
    if (oldValue !== newValue) {
      diff[key] = [oldValue, newValue]
    }
  }

  return diff
}
