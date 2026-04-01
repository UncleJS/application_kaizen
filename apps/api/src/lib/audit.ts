import { db } from './db'
import { auditLog } from '@kaizen/db'
import type { AUDIT_ACTION, ENTITY_TYPE } from '@kaizen/shared'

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
  meta?:       Record<string, unknown>
}

// ─── writeAudit ───────────────────────────────────────────────────────────────
// INSERT-only — the audit log is immutable.
// diff should contain ONLY the changed fields: { fieldName: [oldValue, newValue] }
// meta is free-form context (e.g. { reason, ip, userAgent }).

export async function writeAudit(params: AuditParams): Promise<void> {
  const { tenantId, entityType, entityId, action, actorId, diff, meta } = params

  await db.insert(auditLog).values({
    tenantId,
    entityType,
    entityId,
    action,
    actorId,
    diff: diff ? JSON.stringify(diff) : null,
    meta: meta ? JSON.stringify(meta) : null,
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
