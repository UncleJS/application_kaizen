/**
 * apps/api/src/lib/numbers.ts
 *
 * Numeric input for DECIMAL columns. Clients send numbers (numeric strings are
 * still accepted for older clients); drizzle stores DECIMAL as a string.
 */

import { ERROR_CODE } from '@kaizen/shared'

const DECIMAL = /^-?\d+(\.\d+)?$/

/** undefined = not sent, null = cleared, false = invalid, otherwise the string to store. */
export function readDecimal(value: unknown): string | null | undefined | false {
  if (value === undefined) return undefined
  if (value === null) return null
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : false
  if (typeof value === 'string') {
    const trimmed = value.trim()
    if (trimmed === '') return null
    return DECIMAL.test(trimmed) ? trimmed : false
  }
  return false
}

export function invalidNumber(field: string) {
  return {
    success: false as const,
    error: { code: ERROR_CODE.INVALID_NUMBER, message: `${field} must be a number`, details: { field } },
  }
}
