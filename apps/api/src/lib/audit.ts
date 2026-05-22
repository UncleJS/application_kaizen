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
  diff?:       Record<string, unknown>
  meta?:       AuditMeta
}

// ─── writeAudit ───────────────────────────────────────────────────────────────
// INSERT-only — the audit log is immutable.
// diff should contain ONLY the changed fields: { fieldName: [oldValue, newValue] }
// meta is typed context — see AuditMeta in @kaizen/shared. Recognised fields are
// persisted to their matching audit_log columns; unknown keys are dropped.

export async function writeAudit(params: AuditParams): Promise<void> {
  const { tenantId, entityType, entityId, action, actorId, diff, meta } = params
  const note = meta?.note ?? meta?.reason ?? null

  await db.insert(auditLog).values({
    tenantId,
    entityType,
    entityId,
    action,
    changedBy: actorId,
    diff:      diff ?? null,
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
