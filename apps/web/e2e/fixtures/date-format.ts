import { expect, type Page } from '@playwright/test'

/** Locale-style dates and 12-hour clock text: never allowed on screen. */
export const LOCALE_DATE_PATTERN = /\b\d{1,2}\/\d{1,2}\/\d{4}\b/
export const AM_PM_PATTERN       = /\b(AM|PM)\b/

/**
 * Fail if the visible page text contains an M/d/yyyy date or AM/PM.
 * The suite runs with locale en-US and a New York time zone, so any date
 * rendered with browser locale defaults (toLocaleString, Intl, date-fns
 * defaults) shows up here.
 */
export async function expectNoLocaleDates(page: Page): Promise<void> {
  const text = await page.locator('body').innerText()
  const date = LOCALE_DATE_PATTERN.exec(text)
  const ampm = AM_PM_PATTERN.exec(text)
  expect(date?.[0], `locale date "${date?.[0]}" on ${page.url()}`).toBeUndefined()
  expect(ampm?.[0], `12-hour clock text "${ampm?.[0]}" on ${page.url()}`).toBeUndefined()
}
