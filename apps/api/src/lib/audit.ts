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

export function buildDiff(
  before: Record<string, unknown>,
  after:  Record<string, unknown>,
): Record<string, [unknown, unknown]> {
  const diff: Record<string, [unknown, unknown]> = {}

  for (const key of Object.keys(after)) {
    // Skip undefined values in the update
    if (after[key] === undefined) continue

    // Record changed fields as [before, after]
    if (before[key] !== after[key]) {
      diff[key] = [before[key] ?? null, after[key] ?? null]
    }
  }

  return diff
}
