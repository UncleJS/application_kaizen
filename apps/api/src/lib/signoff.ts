/**
 * apps/api/src/lib/signoff.ts
 *
 * Sign-off endpoints (A3 approve, benefit verify). The signer is always the
 * caller and the time is always UTC now: clients cannot forge either value.
 */

import type { AUDIT_ACTION, ENTITY_TYPE, JwtPayload } from '@kaizen/shared'
import { ROLE } from '@kaizen/shared'
import { requireRole } from '../middleware/auth'
import {
  guardedUpdate,
  missingExpectedUpdatedAt,
  parseExpectedUpdatedAt,
  writeConflictResponse,
} from './concurrency'

type ErrorSet = { status?: number | string }
type AuditActionCode = typeof AUDIT_ACTION[keyof typeof AUDIT_ACTION]
type EntityTypeCode  = typeof ENTITY_TYPE[keyof typeof ENTITY_TYPE]

export interface SignOff {
  table:      any
  label:      string
  entityType: EntityTypeCode
  byField:    string
  atField:    string
  action:     AuditActionCode
  /** true = sign, false = withdraw the sign-off */
  sign:       boolean
}

export async function applySignOff(
  user: JwtPayload,
  id:   number,
  body: { expectedUpdatedAt?: string },
  set:  ErrorSet,
  opts: SignOff,
) {
  requireRole(user, ROLE.MANAGER)
  const expected = parseExpectedUpdatedAt(body?.expectedUpdatedAt)
  if (!expected) return missingExpectedUpdatedAt(set)

  try {
    const updated = await guardedUpdate<Record<string, any> & { updatedAt: Date }>({
      table:    opts.table,
      id,
      tenantId: user.tenantId,
      expected,
      label:    opts.label,
      updates:  {
        [opts.byField]: opts.sign ? user.sub : null,
        [opts.atField]: opts.sign ? new Date() : null,
        updatedBy:      user.sub,
      },
      audit: (before, values) => ({
        tenantId:   user.tenantId,
        entityType: opts.entityType,
        entityId:   id,
        action:     opts.action,
        actorId:    user.sub,
        diff: {
          [opts.byField]: [before[opts.byField] ?? null, values[opts.byField]],
          [opts.atField]: [before[opts.atField] ?? null, values[opts.atField]],
        },
      }),
    })
    return { success: true as const, data: updated }
  } catch (err) {
    return writeConflictResponse(err, set)
  }
}
