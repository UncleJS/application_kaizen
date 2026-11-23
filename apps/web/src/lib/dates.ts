/**
 * The ONE place the web app formats or parses dates.
 *
 * Rules (see the repo's date conventions):
 *  - Display: `yyyy-MM-dd HH:mm:ss` (24-hour) in the viewer's local time;
 *    dates alone as `yyyy-MM-dd`. Never locale formats (M/d/yyyy, AM/PM).
 *  - API / storage: UTC, ISO 8601 with `Z` (`2026-11-08T14:05:09Z`).
 *  - Date-only values are stored as a UTC calendar day (midnight or noon
 *    UTC) and are shown as that UTC day, whatever the viewer's zone.
 *
 * Everything is built from Date getters, so the output does not depend on
 * the browser's locale. Do not use toLocale*(), Intl.DateTimeFormat or
 * date-fns `format` elsewhere; add a function here instead.
 */

export type DateInput = string | number | Date | null | undefined

const pad2 = (n: number) => String(n).padStart(2, '0')

/** Parse any supported input to a valid Date, or null. */
export function toDate(v: DateInput): Date | null {
  if (v === null || v === undefined || v === '') return null
  const d = v instanceof Date ? v : new Date(v)
  return Number.isNaN(d.getTime()) ? null : d
}

/** Milliseconds since the epoch, or 0 for empty/invalid input (for sorting). */
export function toEpochMs(v: DateInput): number {
  return toDate(v)?.getTime() ?? 0
}

/** Compare two date values for Array.sort (empty/invalid sort first). */
export function compareDates(a: DateInput, b: DateInput): number {
  return toEpochMs(a) - toEpochMs(b)
}

// ─── Formatting building blocks ──────────────────────────────────────────────

/** Local calendar day of a Date, `yyyy-MM-dd`. */
export function formatLocalDate(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
}

/** Local date and time of a Date, `yyyy-MM-dd HH:mm:ss`. */
export function formatLocalDateTime(d: Date): string {
  return `${formatLocalDate(d)} ${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`
}

/** UTC calendar day of a Date, `yyyy-MM-dd`. */
export function formatUtcDate(d: Date): string {
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`
}

/** Local year and month, `yyyy-MM` (calendar captions). */
export function formatLocalMonth(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`
}

/** UTC ISO 8601 with `Z` and no milliseconds, for the API. */
export function toUtcIso(d: Date): string {
  return d.toISOString().replace(/\.\d{3}Z$/, 'Z')
}

function isUtcDayMarker(d: Date): boolean {
  const h = d.getUTCHours()
  return (h === 0 || h === 12) && d.getUTCMinutes() === 0 && d.getUTCSeconds() === 0 && d.getUTCMilliseconds() === 0
}

// ─── Display ─────────────────────────────────────────────────────────────────

/** UTC value → local `yyyy-MM-dd HH:mm:ss`. '—' for empty or invalid input. */
export function fmtDateTime(v: DateInput): string {
  const d = toDate(v)
  return d ? formatLocalDateTime(d) : '—'
}

/**
 * Value → `yyyy-MM-dd`. Date-only values (midnight or noon UTC) keep their
 * UTC day; other timestamps show the viewer's local day. '—' when empty.
 */
export function fmtDate(v: DateInput): string {
  const d = toDate(v)
  if (!d) return '—'
  return isUtcDayMarker(d) ? formatUtcDate(d) : formatLocalDate(d)
}

// ─── Form values ─────────────────────────────────────────────────────────────

/** Date-only value (UTC calendar day) → `yyyy-MM-dd` for DateOnlyInput. '' when empty. */
export function fmtDateForInput(v: DateInput): string {
  const d = toDate(v)
  return d ? formatUtcDate(d) : ''
}

/** UTC value → local `yyyy-MM-dd HH:mm:ss` for DateTimeInput. '' when empty or invalid. */
export function utcToLocalDateTime(v: DateInput): string {
  const d = toDate(v)
  return d ? formatLocalDateTime(d) : ''
}

/** Alias of utcToLocalDateTime, kept for existing callers. */
export const fmtDateTimeForInput = utcToLocalDateTime

/**
 * Strict `yyyy-MM-dd` → Date at local midnight (for the calendar picker).
 * Null for anything else, including impossible days like 2026-02-30.
 */
export function parseDateOnly(s: string | null | undefined): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec((s ?? '').trim())
  if (!m) return null
  const [y, mo, da] = [Number(m[1]), Number(m[2]), Number(m[3])]
  const d = new Date(y, mo - 1, da)
  return d.getFullYear() === y && d.getMonth() === mo - 1 && d.getDate() === da ? d : null
}

/**
 * Local `yyyy-MM-dd HH:mm[:ss]` (typed in the viewer's time zone) → UTC ISO
 * with `Z`. A date alone means local midnight. Null for empty or invalid
 * input. A wall time skipped by a DST jump moves forward by the gap (the
 * JavaScript Date rule); a repeated wall time takes the earlier instant.
 */
export function localDateTimeToUtcIso(local: string | null | undefined): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?$/.exec((local ?? '').trim())
  if (!m) return null
  const [y, mo, da] = [Number(m[1]), Number(m[2]), Number(m[3])]
  const [h, mi, se] = [Number(m[4] ?? 0), Number(m[5] ?? 0), Number(m[6] ?? 0)]
  if (h > 23 || mi > 59 || se > 59) return null
  const d = new Date(y, mo - 1, da, h, mi, se)
  if (Number.isNaN(d.getTime())) return null
  // Reject overflow such as 2026-02-30 (compare the requested calendar day,
  // allowing only a DST-gap shift of the hour).
  const dayCheck = new Date(y, mo - 1, da)
  if (dayCheck.getFullYear() !== y || dayCheck.getMonth() !== mo - 1 || dayCheck.getDate() !== da) return null
  return toUtcIso(d)
}

// ─── Now ─────────────────────────────────────────────────────────────────────

/** Today in the viewer's time zone, `yyyy-MM-dd`. */
export function localToday(now: Date = new Date()): string {
  return formatLocalDate(now)
}

/** Now in the viewer's time zone, `yyyy-MM-dd HH:mm:ss`. */
export function localNow(now: Date = new Date()): string {
  return formatLocalDateTime(now)
}

/** Whether a due date's (UTC) calendar day is before the viewer's local today. */
export function isOverdue(dueDate: DateInput, now: Date = new Date()): boolean {
  const d = toDate(dueDate)
  if (!d) return false
  return formatUtcDate(d) < localToday(now)
}
