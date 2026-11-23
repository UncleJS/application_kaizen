const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/
const DATE_TIME = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})$/
const ISO_ZONED = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(\.\d{1,6})?(Z|[+-]\d{2}:\d{2})$/

/** Calendar day stored at noon UTC so every timezone shows the picked day. */
export function parseDateOnly(value: string): Date | null {
  const match = DATE_ONLY.exec(value)
  if (!match) return null
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const date = new Date(Date.UTC(year, month - 1, day, 12, 0, 0, 0))
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    return null
  }
  return date
}

/**
 * null or '' clears the column.
 * A yyyy-MM-dd value becomes noon UTC.
 * Anything else is rejected by the caller.
 */
export function readDateOnly(value: string | null): Date | null | false {
  if (value == null || value === '') return null
  return parseDateOnly(value) ?? false
}

/**
 * Date-only noon UTC, a yyyy-MM-dd HH:mm:ss clock time read as UTC, or a full
 * ISO 8601 value with Z or an offset (what the web client sends).
 */
export function parseTimestamp(value: string): Date | null {
  const dateOnly = parseDateOnly(value)
  if (dateOnly) return dateOnly
  const zoned = ISO_ZONED.exec(value)
  if (zoned) {
    if (Number(zoned[4]) > 23 || Number(zoned[5]) > 59 || Number(zoned[6]) > 59) return null
    const date = new Date(value)
    return Number.isNaN(date.getTime()) ? null : date
  }
  const match = DATE_TIME.exec(value)
  if (!match) return null
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const hour = Number(match[4])
  const minute = Number(match[5])
  const second = Number(match[6])
  if (hour > 23 || minute > 59 || second > 59) return null
  const date = new Date(Date.UTC(year, month - 1, day, hour, minute, second))
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    return null
  }
  return date
}

export function invalidDate(field: string) {
  return {
    success: false as const,
    error: { code: 'INVALID_DATE' as const, message: `${field} must be yyyy-MM-dd` },
  }
}
