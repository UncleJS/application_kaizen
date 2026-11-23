/**
 * apps/api/src/lib/concurrency.ts
 *
 * Optimistic concurrency for PATCH-style writes.
 *
 * The client sends back `expectedUpdatedAt`: the exact `updatedAt` value the
 * API returned for the record it edited. The write runs in a transaction that
 * locks the row (SELECT ... FOR UPDATE), checks it is not archived, and
 * compares `updated_at_UTC` with the expected value. A mismatch means someone
 * else saved in the meantime, and the request fails with 409 STALE_WRITE.
 *
 * `updated_at_UTC` is a TIMESTAMP with second precision, so the comparison is
 * done at whole seconds. To make sure two saves inside the same second still
 * produce different versions, every guarded write sets updatedAt explicitly to
 * max(now, previous + 1s) instead of relying on ON UPDATE CURRENT_TIMESTAMP.
 */

import { and, eq, type SQL } from 'drizzle-orm'
import { db, withTransaction } from './db'
import { writeAudit, type AuditParams } from './audit'
import { ERROR_CODE } from '@kaizen/shared'

type ErrorSet = { status?: number | string }

type ErrorBody = {
  success: false
  error:   { code: string; message: string; details?: unknown }
}

export const STALE_WRITE_MESSAGE =
  'This record was changed by someone else. Reload to see the latest version.'

/** Thrown inside a guarded transaction; converted to an HTTP error by writeConflictResponse. */
export class WriteConflict extends Error {
  constructor(
    readonly status: number,
    readonly code:   string,
    message:         string,
  ) {
    super(message)
  }
}

const ISO_8601 = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?(Z|[+-]\d{2}:\d{2})$/

/** Parses the ISO 8601 `expectedUpdatedAt` the client sends. Null when invalid. */
export function parseExpectedUpdatedAt(value: unknown): Date | null {
  if (typeof value !== 'string' || !ISO_8601.test(value)) return null
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date
}

function toSecond(value: Date): number {
  return Math.floor(value.getTime() / 1000)
}

export function sameSecond(a: Date, b: Date): boolean {
  return toSecond(a) === toSecond(b)
}

/** The next updatedAt value: now, but always at least one second after previous. */
export function nextUpdatedAt(previous: Date | null | undefined): Date {
  const now = toSecond(new Date())
  const prev = previous ? toSecond(previous) : 0
  return new Date(Math.max(now, prev + 1) * 1000)
}

/** 422 when expectedUpdatedAt is missing or not ISO 8601. */
export function missingExpectedUpdatedAt(set: ErrorSet): ErrorBody {
  set.status = 422
  return {
    success: false,
    error: {
      code:    ERROR_CODE.VALIDATION_ERROR,
      message: 'expectedUpdatedAt is required and must be the ISO 8601 updatedAt value of the record',
    },
  }
}

/** True when the PATCH body has at least one field other than the ignored ones. */
export function hasUpdateFields(
  body: Record<string, unknown> | null | undefined,
  ignore: readonly string[] = ['expectedUpdatedAt'],
): boolean {
  if (!body || typeof body !== 'object') return false
  return Object.keys(body).some((key) => !ignore.includes(key) && body[key] !== undefined)
}

/** 400 for a PATCH that carries nothing to change. */
export function emptyUpdate(set: ErrorSet): ErrorBody {
  set.status = 400
  return {
    success: false,
    error: { code: ERROR_CODE.EMPTY_UPDATE, message: 'The request has no fields to update' },
  }
}

/**
 * Lock one row for update and check it against expectedUpdatedAt.
 * Must run inside withTransaction(). Throws WriteConflict on a mismatch.
 * Pass expected = null to lock and check the archive state only.
 */
export async function lockForWrite<TRow extends { updatedAt: Date; archivedAt?: Date | null }>(
  table:    any,
  where:    SQL | undefined,
  expected: Date | null,
  label = 'Record',
): Promise<TRow> {
  const [row] = (await db.select().from(table).where(where).limit(1).for('update')) as TRow[]
  if (!row) throw new WriteConflict(404, ERROR_CODE.NOT_FOUND, `${label} not found`)
  if (row.archivedAt) throw new WriteConflict(409, ERROR_CODE.ARCHIVED, `${label} is archived`)
  if (expected && !sameSecond(row.updatedAt, expected)) {
    throw new WriteConflict(409, ERROR_CODE.STALE_WRITE, STALE_WRITE_MESSAGE)
  }
  return row
}

export interface GuardedUpdate<TRow> {
  /** Drizzle table with id, tenantId, updatedAt and archivedAt columns. */
  table:    any
  id:       number
  tenantId: number
  expected: Date | null
  label?:   string
  /** The column values to set. A function receives the locked row. */
  updates:  Record<string, unknown> | ((before: TRow) => Record<string, unknown>)
  /** Audit entry to write in the same transaction. Return null to skip. */
  audit?:   (before: TRow, updates: Record<string, unknown>) => AuditParams | null
  /** Extra checks under the row lock, before `updates` is evaluated. Throw WriteConflict to refuse. */
  beforeWrite?: (before: TRow) => Promise<void> | void
}

/**
 * Lock, compare, update and audit in one transaction, then return the fresh row.
 * Throws WriteConflict (404 / 409) when the row is missing, archived or stale.
 */
export async function guardedUpdate<TRow extends { updatedAt: Date; archivedAt?: Date | null }>(
  opts: GuardedUpdate<TRow>,
): Promise<TRow> {
  const { table } = opts
  const byId = and(eq(table.id, opts.id), eq(table.tenantId, opts.tenantId))
  return withTransaction(async () => {
    const before = await lockForWrite<TRow>(table, byId, opts.expected, opts.label)
    if (opts.beforeWrite) await opts.beforeWrite(before)
    const values = typeof opts.updates === 'function' ? opts.updates(before) : opts.updates
    const updates = { ...values, updatedAt: nextUpdatedAt(before.updatedAt) }
    await db.update(table).set(updates as never).where(byId)
    const entry = opts.audit?.(before, values)
    if (entry) await writeAudit(entry)
    const [after] = (await db.select().from(table).where(byId).limit(1)) as TRow[]
    return after as TRow
  })
}

/** Converts a WriteConflict to its HTTP error body. Rethrows anything else. */
export function writeConflictResponse(err: unknown, set: ErrorSet): ErrorBody {
  if (err instanceof WriteConflict) {
    set.status = err.status
    return { success: false, error: { code: err.code, message: err.message } }
  }
  throw err
}

/** The status changed since the client loaded it (status-transition endpoints). */
export function staleStatus(): WriteConflict {
  return new WriteConflict(409, ERROR_CODE.STALE_STATUS, 'Status changed before this update was saved')
}

/**
 * Optional expectedUpdatedAt for status endpoints.
 * Returns undefined when absent, null when present but invalid, else the Date.
 */
export function optionalExpectedUpdatedAt(value: unknown): Date | null | undefined {
  if (value === undefined) return undefined
  return parseExpectedUpdatedAt(value)
}
