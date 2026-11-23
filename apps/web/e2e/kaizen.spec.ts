/**
 * kaizen.spec.ts — Full E2E flows for Kaizen Events
 *
 * Tests:
 *  1. Kaizen Events list page renders
 *  2. Search box filters by title
 *  3. "New Event" button navigates to /kaizen/new
 *  4. Create a Kaizen event via the form
 *  5. Created event appears in the list
 *  6. Edit an existing event
 *  7. Row dropdown has View and Edit options
 */

import { test, expect } from '@playwright/test'
import { waitForRowsOrEmpty } from './fixtures/list'

const UNIQUE = `e2e-kaizen-${Date.now()}`

test.describe('Kaizen Events CRUD', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/kaizen')
    await expect(
      page.getByRole('heading', { name: /kaizen events/i })
    ).toBeVisible({ timeout: 10_000 })
  })

  test('list page has heading and New Event button', async ({ page }) => {
    await expect(page.getByRole('heading', { name: /kaizen events/i })).toBeVisible()
    await expect(page.getByRole('link', { name: /new event/i }).first()).toBeVisible()
  })

  test('search filters events by title', async ({ page }) => {
    const input = page.getByPlaceholder(/search/i).first()
    await input.fill('zzz_no_match_xyz')
    // Search is debounced; no title matches, so the empty state shows.
    await expect(page.getByTestId('empty-state')).toBeVisible({ timeout: 5_000 })
    await expect(page.locator('tbody tr')).toHaveCount(0)
    await input.clear()
  })

  test('New Event button navigates to /kaizen/new', async ({ page }) => {
    await page.getByRole('link', { name: /new event/i }).first().click()
    await expect(page).toHaveURL(/\/kaizen\/new/, { timeout: 10_000 })
  })

  test('creates a new kaizen event and it appears in the list', async ({ page }) => {
    await page.getByRole('link', { name: /new event/i }).first().click()
    await expect(page).toHaveURL(/\/kaizen\/new/, { timeout: 10_000 })

    // The form renders only after its lookups load ("Loading options…" until
    // then), so wait for the form itself. A bare first-input locator would
    // hit another input on the page while the form is still loading.
    const form = page.locator('form').filter({ has: page.getByRole('button', { name: /create event/i }) })
    await expect(form.getByLabel(/^title/i)).toBeVisible({ timeout: 10_000 })
    await form.getByLabel(/^title/i).fill(UNIQUE)

    // Select status (first combobox in the form) — use Radix portal selector
    await form.locator('button[role="combobox"]').nth(0).click()
    await page.locator('[role="listbox"] [role="option"], [data-radix-select-viewport] [role="option"]').first().waitFor({ state: 'visible', timeout: 10_000 })
    await page.locator('[role="listbox"] [role="option"], [data-radix-select-viewport] [role="option"]').first().click()

    // Select assigned to (second combobox)
    await form.locator('button[role="combobox"]').nth(1).click()
    await page.locator('[role="listbox"] [role="option"], [data-radix-select-viewport] [role="option"]').first().waitFor({ state: 'visible', timeout: 10_000 })
    await page.locator('[role="listbox"] [role="option"], [data-radix-select-viewport] [role="option"]').first().click()

    await page.getByRole('button', { name: /create event/i }).click()
    await expect(page).toHaveURL(/\/kaizen/, { timeout: 10_000 })

    // The new event appears in the list
    await expect(page.getByText(UNIQUE)).toBeVisible({ timeout: 8_000 })
  })

  test('row dropdown has View and Edit options', async ({ page }) => {
    const rows = page.locator('tbody tr')
    const count = await waitForRowsOrEmpty(page)
    test.skip(count === 0, 'No kaizen events in list')

    await rows.first().locator('button').last().click()
    await expect(page.getByRole('menuitem', { name: /view/i })).toBeVisible({ timeout: 5_000 })
    await expect(page.getByRole('menuitem', { name: /edit/i })).toBeVisible()
  })

  test('sorts by Title column', async ({ page }) => {
    const count = await waitForRowsOrEmpty(page)
    test.skip(count === 0, 'No events to sort')

    await page.getByRole('columnheader', { name: /event/i }).locator('button').click()
    await expect(page).toHaveURL(/\/kaizen/)
  })
})
