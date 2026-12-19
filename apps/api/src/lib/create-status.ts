/**
 * apps/api/src/lib/create-status.ts
 *
 * Create-time status rules and the audit action for field updates.
 *
 * A new item starts as Draft and a new action as Not Started. Any later
 * status has to go through the status-transition endpoint, so the transition
 * rules and lifecycle dates always apply. The create body may leave the
 * status out (the initial status is used) or name the initial status; any
 * other status is refused with 422 INVALID_TRANSITION.
 */

import { and, eq } from 'drizzle-orm'
import { lkpStatus } from '@kaizen/db'
import { AUDIT_ACTION, ERROR_CODE } from '@kaizen/shared'
import { db } from './db'
import { statusForEntity } from './tenant-validation'

type StatusRow = { id: number; code: string }

type InitialStatusResult =
  | { ok: true; status: StatusRow }
  | {
      ok: false
      error: {
        success: false
        error: { code: string; message: string; details?: { allowed: string[] } }
      }
    }

/**
 * The status a new record is created in. `requestedId` is the optional
 * statusId from the create body.
 */
export async function initialStatus(
  entityType: string,
  initialCode: string,
  requestedId: number | undefined,
): Promise<InitialStatusResult> {
  if (requestedId !== undefined) {
    const requested = await statusForEntity(requestedId, entityType)
    if (!requested) {
      return {
        ok: false,
        error: { success: false, error: { code: ERROR_CODE.INVALID_STATUS, message: `Invalid ${entityType} status` } },
      }
    }
    if (requested.code !== initialCode) {
      return {
        ok: false,
        error: {
          success: false,
          error: {
            code:    ERROR_CODE.INVALID_TRANSITION,
            message: `A new ${entityType} must start as '${initialCode}', not '${requested.code}'. Change the status after it is created.`,
            details: { allowed: [initialCode] },
          },
        },
      }
    }
    return { ok: true, status: requested }
  }

  const [row] = await db
    .select({ id: lkpStatus.id, code: lkpStatus.code })
    .from(lkpStatus)
    .where(and(
      eq(lkpStatus.entityType, entityType),
      eq(lkpStatus.code, initialCode),
      eq(lkpStatus.isActive, true),
    ))
    .limit(1)
  if (!row) {
    return {
      ok: false,
      error: {
        success: false,
        error: { code: ERROR_CODE.INVALID_STATUS, message: `The '${initialCode}' ${entityType} status is not configured` },
      },
    }
  }
  return { ok: true, status: row }
}

/**
 * Audit action and diff for a field update: ASSIGN when the assignee changed
 * (the row keeps the full diff), UPDATE otherwise.
 */
export function updateAuditAction(diff: Record<string, [unknown, unknown]>): {
  action: typeof AUDIT_ACTION.ASSIGN | typeof AUDIT_ACTION.UPDATE
  diff:   Record<string, [unknown, unknown]>
} {
  return {
    action: 'assignedTo' in diff ? AUDIT_ACTION.ASSIGN : AUDIT_ACTION.UPDATE,
    diff,
  }
}
