/**
 * apps/api/src/lib/status.ts
 *
 * Shared status-transition rules and lifecycle dates.
 *
 * Every status change goes through one of the *Lifecycle helpers, so the
 * lifecycle columns always match the status: moving to a resolved status sets
 * the date, and reopening clears it again.
 */

import { ERROR_CODE } from '@kaizen/shared'

type Dates = Record<string, Date | number | null>

const ITEM_RESOLVED = new Set(['closed', 'verified', 'rejected'])

/** Item dates for a move from `fromCode` (null on create) to `toCode`. */
export function itemLifecycle(fromCode: string | null, toCode: string, now = new Date()): Dates {
  const out: Dates = {}
  if (ITEM_RESOLVED.has(toCode)) {
    // Keep the first resolution date when moving between resolved states
    // (verified -> closed); set it when the item becomes resolved.
    if (!fromCode || !ITEM_RESOLVED.has(fromCode)) out.resolvedAt = now
  } else {
    out.resolvedAt = null
  }
  out.closedAt = toCode === 'closed' ? now : null
  if (toCode === 'verified') out.verifiedAt = now
  else if (toCode !== 'closed') out.verifiedAt = null
  return out
}

/** Action dates: completedAt is set on complete and cleared otherwise. */
export function actionLifecycle(toCode: string, now = new Date()): Dates {
  return { completedAt: toCode === 'complete' ? now : null }
}

/** RCA review fields: approving records the reviewer, sending back clears it. */
export function rcaLifecycle(toCode: string, actorId: number, now = new Date()): Dates {
  if (toCode === 'approved') return { reviewedAt: now, reviewedBy: actorId }
  if (toCode === 'draft' || toCode === 'in_review') return { reviewedAt: null, reviewedBy: null }
  return {}
}

/**
 * Null when `fromCode -> toCode` is allowed by `map` (or is a no-op).
 * Otherwise the 422 error body.
 */
export function transitionError(
  map:      Record<string, string[]>,
  fromCode: string,
  toCode:   string,
): { success: false; error: { code: string; message: string; details: { allowed: string[] } } } | null {
  if (fromCode === toCode) return null
  const allowed = map[fromCode] ?? []
  if (allowed.includes(toCode)) return null
  return {
    success: false,
    error: {
      code:    ERROR_CODE.INVALID_TRANSITION,
      message: `Transition from '${fromCode}' to '${toCode}' is not allowed`,
      details: { allowed },
    },
  }
}
