/**
 * apps/api/src/lib/validators.ts
 *
 * Composite "validate this input against the tenant's lookup tables" helpers.
 * Each route used to repeat the same `if (!await isXxx(...)) return error`
 * block 3–5 times; this module consolidates the common shapes into a single
 * helper per entity that returns either `null` (valid) or a typed
 * `ValidationError` envelope the route can return directly.
 *
 * Keep these helpers thin — they only check tenant-scoped FK validity. Any
 * cross-field business logic (e.g. status transitions) belongs in the route.
 */

import {
  isActiveTenantMember,
  isTenantTeam,
  isTenantArea,
} from './tenant-validation'
import { ERROR_CODE } from '@kaizen/shared'

export interface ValidationError {
  status:  number
  code:    string
  message: string
}

interface TenantRefs {
  /** Required: the owning user. If undefined, the check is skipped. */
  assignedTo?: number
  /** Optional team. Null/undefined → skip. */
  teamId?:     number | null
  /** Optional area. Null/undefined → skip. */
  areaId?:     number | null
  /** Optional approver (a3, kpi). Null/undefined → skip. */
  approvedBy?: number | null
  /** Optional verifier (benefits). Null/undefined → skip. */
  verifiedBy?: number | null
  /** Optional reviewer (rca). Null/undefined → skip. */
  reviewedBy?: number | null
}

/**
 * Validate every tenant-scoped FK reference in one shot. Returns the first
 * problem found (so callers can return it as the API error) or null if all
 * provided references are valid for the tenant.
 *
 * Skipped if the field is undefined or null in `refs`; the route handler is
 * responsible for enforcing requiredness via the Elysia body schema.
 */
export async function validateTenantRefs(
  tenantId: number,
  refs:     TenantRefs,
): Promise<ValidationError | null> {
  if (refs.assignedTo !== undefined && !(await isActiveTenantMember(tenantId, refs.assignedTo))) {
    return { status: 422, code: ERROR_CODE.INVALID_ASSIGNEE, message: 'Assigned user is not an active member of this tenant' }
  }
  if (refs.teamId !== undefined && refs.teamId !== null && !(await isTenantTeam(tenantId, refs.teamId))) {
    return { status: 422, code: ERROR_CODE.INVALID_TEAM, message: 'Team not found in this tenant' }
  }
  if (refs.areaId !== undefined && refs.areaId !== null && !(await isTenantArea(tenantId, refs.areaId))) {
    return { status: 422, code: ERROR_CODE.INVALID_AREA, message: 'Area not found in this tenant' }
  }
  if (refs.approvedBy !== undefined && refs.approvedBy !== null && !(await isActiveTenantMember(tenantId, refs.approvedBy))) {
    return { status: 422, code: ERROR_CODE.INVALID_APPROVER, message: 'Approver is not an active member of this tenant' }
  }
  if (refs.verifiedBy !== undefined && refs.verifiedBy !== null && !(await isActiveTenantMember(tenantId, refs.verifiedBy))) {
    return { status: 422, code: ERROR_CODE.INVALID_VERIFIER, message: 'Verifier is not an active member of this tenant' }
  }
  if (refs.reviewedBy !== undefined && refs.reviewedBy !== null && !(await isActiveTenantMember(tenantId, refs.reviewedBy))) {
    return { status: 422, code: ERROR_CODE.INVALID_ASSIGNEE, message: 'Reviewer is not an active member of this tenant' }
  }
  return null
}

/**
 * Convenience: convert a ValidationError into the API error envelope shape and
 * set the response status in one line.
 *
 * Usage:
 *   const err = await validateTenantRefs(user.tenantId, { assignedTo, teamId })
 *   if (err) return failValidation(set, err)
 */
export function failValidation(
  set: { status?: number | string },
  err: ValidationError,
): { success: false; error: { code: string; message: string } } {
  set.status = err.status
  return { success: false, error: { code: err.code, message: err.message } }
}
