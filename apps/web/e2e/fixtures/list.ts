import { expect, type Page } from '@playwright/test'
import { expectNoLocaleDates } from './date-format'

/**
 * Wait until a list page has finished loading: either at least one table
 * row or the empty state is on screen. Returns the number of rows, so a
 * test can skip when the list is genuinely empty (rather than reading
 * `rows.count()` before the data has arrived, which is always 0). It also
 * asserts the page shows no M/d/yyyy or AM/PM text.
 */
export async function waitForRowsOrEmpty(page: Page, timeout = 10_000): Promise<number> {
  const rows = page.locator('tbody tr')
  await expect(rows.first().or(page.getByTestId('empty-state'))).toBeVisible({ timeout })
  // Every loaded list is also checked for locale-formatted dates.
  await expectNoLocaleDates(page)
  return rows.count()
}

/** Header every state-changing API call needs (the API's CSRF check). */
export const CSRF_HEADERS = { 'X-Requested-With': 'kaizen' } as const
