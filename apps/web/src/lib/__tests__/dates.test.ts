/// <reference types="bun" />
/**
 * Tests for the single date module. Run under two non-UTC zones:
 *   TZ=America/New_York bun test src/lib/__tests__
 *   TZ=Asia/Kolkata     bun test src/lib/__tests__
 * (`bun run test:unit` does both.) The suite fails if TZ is unset or UTC,
 * so a run that silently ignores the zone cannot pass.
 */
import { describe, expect, test } from 'bun:test'
import {
  compareDates, fmtDate, fmtDateForInput, fmtDateTime, formatLocalMonth, isOverdue,
  localDateTimeToUtcIso, localNow, localToday, parseDateOnly, toDate, toEpochMs, toUtcIso,
  utcToLocalDateTime,
} from '../dates'

type Zone = 'America/New_York' | 'Asia/Kolkata'
const TZ = process.env.TZ as Zone | undefined

const LOCALE_DATE = /\b\d{1,2}\/\d{1,2}\/\d{4}\b/
const AM_PM = /\b(AM|PM)\b/i
const DISPLAY = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/

test('runs in a supported non-UTC zone', () => {
  expect(['America/New_York', 'Asia/Kolkata']).toContain(TZ ?? 'unset')
  // Offset is non-zero in both zones, at least in January.
  expect(new Date('2026-01-15T12:00:00Z').getTimezoneOffset()).not.toBe(0)
})

const zone = (TZ ?? 'America/New_York') as Zone

// UTC instant → expected local display per zone.
const DISPLAY_CASES: Array<{ utc: string; ny: string; kol: string }> = [
  { utc: '2026-11-08T14:05:09Z', ny: '2026-11-08 09:05:09', kol: '2026-11-08 19:35:09' },
  // Afternoon UTC crosses midnight in Kolkata; morning UTC is the day before in New York.
  { utc: '2026-07-01T20:00:00Z', ny: '2026-07-01 16:00:00', kol: '2026-07-02 01:30:00' },
  { utc: '2026-01-01T03:00:00Z', ny: '2025-12-31 22:00:00', kol: '2026-01-01 08:30:00' },
  // Afternoon, so a 12-hour clock would print PM.
  { utc: '2026-03-20T18:45:00Z', ny: '2026-03-20 14:45:00', kol: '2026-03-21 00:15:00' },
]

describe(`UTC → local display (${zone})`, () => {
  for (const c of DISPLAY_CASES) {
    test(c.utc, () => {
      const want = zone === 'America/New_York' ? c.ny : c.kol
      expect(fmtDateTime(c.utc)).toBe(want)
      expect(utcToLocalDateTime(c.utc)).toBe(want)
      expect(fmtDateTime(new Date(c.utc))).toBe(want)
    })
  }

  test('output is 24-hour yyyy-MM-dd HH:mm:ss, never M/d/yyyy or AM/PM', () => {
    for (const c of DISPLAY_CASES) {
      const out = fmtDateTime(c.utc)
      expect(out).toMatch(DISPLAY)
      expect(out).not.toMatch(LOCALE_DATE)
      expect(out).not.toMatch(AM_PM)
    }
  })

  test('accepts MariaDB-style timestamps with an explicit Z', () => {
    expect(fmtDateTime('2026-11-08T14:05:09.123Z')).toBe(zone === 'America/New_York' ? '2026-11-08 09:05:09' : '2026-11-08 19:35:09')
  })
})

describe(`local → UTC input round-trip (${zone})`, () => {
  test('round-trips typed local values', () => {
    for (const local of ['2026-11-08 09:05:09', '2026-02-28 23:59:59', '2026-12-31 00:00:00', '2026-07-04 13:30:00']) {
      const iso = localDateTimeToUtcIso(local)
      expect(iso).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/)
      expect(utcToLocalDateTime(iso)).toBe(local)
    }
  })

  test('known conversions', () => {
    if (zone === 'America/New_York') {
      expect(localDateTimeToUtcIso('2026-11-08 09:05:09')).toBe('2026-11-08T14:05:09Z') // EST
      expect(localDateTimeToUtcIso('2026-07-01 16:00:00')).toBe('2026-07-01T20:00:00Z') // EDT
    } else {
      expect(localDateTimeToUtcIso('2026-11-08 19:35:09')).toBe('2026-11-08T14:05:09Z')
      expect(localDateTimeToUtcIso('2026-07-02 01:30:00')).toBe('2026-07-01T20:00:00Z')
    }
  })

  test('accepts HH:mm and a date alone (local midnight)', () => {
    const midnight = localDateTimeToUtcIso('2026-05-10')
    expect(utcToLocalDateTime(midnight)).toBe('2026-05-10 00:00:00')
    expect(utcToLocalDateTime(localDateTimeToUtcIso('2026-05-10 07:45'))).toBe('2026-05-10 07:45:00')
  })

  test('DST edges', () => {
    if (zone === 'America/New_York') {
      // 2026-03-08: 02:00 EST jumps to 03:00 EDT. 01:59:59 EST is 06:59:59Z, 03:00 EDT is 07:00Z.
      expect(localDateTimeToUtcIso('2026-03-08 01:59:59')).toBe('2026-03-08T06:59:59Z')
      expect(localDateTimeToUtcIso('2026-03-08 03:00:00')).toBe('2026-03-08T07:00:00Z')
      // 02:30 does not exist: moved forward by the gap to 03:30 EDT.
      expect(localDateTimeToUtcIso('2026-03-08 02:30:00')).toBe('2026-03-08T07:30:00Z')
      // 2026-11-01: 01:30 happens twice; the earlier (EDT) instant is used.
      expect(localDateTimeToUtcIso('2026-11-01 01:30:00')).toBe('2026-11-01T05:30:00Z')
      expect(fmtDateTime('2026-11-01T05:30:00Z')).toBe('2026-11-01 01:30:00')
      expect(fmtDateTime('2026-11-01T06:30:00Z')).toBe('2026-11-01 01:30:00')
    } else {
      // India has no DST: the same dates are plain +05:30.
      expect(localDateTimeToUtcIso('2026-03-08 02:30:00')).toBe('2026-03-07T21:00:00Z')
      expect(localDateTimeToUtcIso('2026-11-01 01:30:00')).toBe('2026-10-31T20:00:00Z')
    }
  })
})

describe(`date-only values (${zone})`, () => {
  test('noon-UTC and midnight-UTC days keep their UTC day in display and inputs', () => {
    for (const v of ['2026-03-15T12:00:00Z', '2026-03-15T00:00:00Z', '2026-03-15T00:00:00.000Z']) {
      expect(fmtDate(v)).toBe('2026-03-15')
      expect(fmtDateForInput(v)).toBe('2026-03-15')
    }
  })

  test('other timestamps show the local day', () => {
    // 2026-03-15T23:00Z is still the 15th in New York, already the 16th in Kolkata.
    expect(fmtDate('2026-03-15T23:00:00Z')).toBe(zone === 'America/New_York' ? '2026-03-15' : '2026-03-16')
  })

  test('parseDateOnly is strict and returns local midnight', () => {
    const d = parseDateOnly('2026-02-28')
    expect(d).not.toBeNull()
    expect([d!.getFullYear(), d!.getMonth(), d!.getDate(), d!.getHours()]).toEqual([2026, 1, 28, 0])
    expect(formatLocalMonth(d!)).toBe('2026-02')
    for (const bad of ['2026-02-30', '2026-13-01', '02/28/2026', '2026-2-28', '', 'nope']) {
      expect(parseDateOnly(bad)).toBeNull()
    }
  })

  test('isOverdue compares the due UTC day with the local today', () => {
    // "now" = 2026-06-10 02:00Z: New York is still 06-09, Kolkata is 06-10.
    const now = new Date('2026-06-10T02:00:00Z')
    expect(localToday(now)).toBe(zone === 'America/New_York' ? '2026-06-09' : '2026-06-10')
    expect(isOverdue('2026-06-09T12:00:00Z', now)).toBe(zone === 'Asia/Kolkata')
    expect(isOverdue('2026-06-10T12:00:00Z', now)).toBe(false)
    expect(isOverdue(null, now)).toBe(false)
    expect(localNow(now)).toMatch(DISPLAY)
  })
})

describe('invalid input', () => {
  test('display falls back to an em dash, inputs to empty', () => {
    for (const bad of [null, undefined, '', 'not a date', '2026-99-99T00:00:00Z']) {
      expect(fmtDateTime(bad)).toBe('—')
      expect(fmtDate(bad)).toBe('—')
      expect(utcToLocalDateTime(bad)).toBe('')
      expect(fmtDateForInput(bad)).toBe('')
      expect(toDate(bad)).toBeNull()
      expect(toEpochMs(bad)).toBe(0)
    }
  })

  test('localDateTimeToUtcIso rejects malformed or impossible values', () => {
    for (const bad of [null, undefined, '', '11/08/2026 09:05:09', '2026-11-08 9:05 PM', '2026-02-30 10:00:00',
      '2026-11-08 24:00:00', '2026-11-08 10:60:00', '2026-11-08 10:00:60', '2026-11-08T14:05:09Z']) {
      expect(localDateTimeToUtcIso(bad)).toBeNull()
    }
  })

  test('toUtcIso drops milliseconds; compareDates sorts invalid first', () => {
    expect(toUtcIso(new Date('2026-11-08T14:05:09.987Z'))).toBe('2026-11-08T14:05:09Z')
    const sorted = ['2026-02-01T00:00:00Z', 'bad', '2026-01-01T00:00:00Z'].sort(compareDates)
    expect(sorted).toEqual(['bad', '2026-01-01T00:00:00Z', '2026-02-01T00:00:00Z'])
  })
})
