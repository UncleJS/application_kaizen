/**
 * vsm.spec.ts — Full E2E flows for Value Stream Maps
 *
 * Tests:
 *  1. VSM list page renders with heading and "New Map" button
 *  2. "New Map" button navigates to /vsm/new
 *  3. Create a new VSM via form
 *  4. Created VSM appears in the list
 *  5. Row dropdown has "Open Canvas" and "Edit Details" options
 *  6. "Open Canvas" opens the React Flow canvas view
 *  7. Canvas has Back button, title, and Save button
 *  8. Navigating back from canvas returns to list
 */

import { test, expect } from '@playwright/test'
import { waitForRowsOrEmpty } from './fixtures/list'

const UNIQUE = `e2e-vsm-${Date.now()}`

test.describe('Value Stream Maps CRUD', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/vsm')
    await expect(
      page.getByRole('heading', { name: /value stream maps/i })
    ).toBeVisible({ timeout: 10_000 })
  })

  test('page has heading and New Map button', async ({ page }) => {
    await expect(page.getByRole('heading', { name: /value stream maps/i })).toBeVisible()
    await expect(page.getByRole('link', { name: /new map/i }).first()).toBeVisible()
  })

  test('New Map button navigates to /vsm/new', async ({ page }) => {
    await page.getByRole('link', { name: /new map/i }).first().click()
    await expect(page).toHaveURL(/\/vsm\/new/, { timeout: 10_000 })
  })

  test('creates a new VSM and it appears in the list', async ({ page }) => {
    await page.getByRole('link', { name: /new map/i }).first().click()
    await expect(page).toHaveURL(/\/vsm\/new/, { timeout: 10_000 })

    await page.locator('input[type="text"], input:not([type])').first().fill(UNIQUE)

    // Wait for lookups to load
    await page.locator('button[role="combobox"]').nth(0).waitFor({ state: 'visible', timeout: 10_000 })

    // Select map state (first combobox)
    await page.locator('button[role="combobox"]').nth(0).click()
    await page.locator('[role="listbox"] [role="option"], [data-radix-select-viewport] [role="option"]').first().waitFor({ state: 'visible', timeout: 10_000 })
    await page.locator('[role="listbox"] [role="option"], [data-radix-select-viewport] [role="option"]').first().click()

    // Select assigned to (second combobox)
    await page.locator('button[role="combobox"]').nth(1).click()
    await page.locator('[role="listbox"] [role="option"], [data-radix-select-viewport] [role="option"]').first().waitFor({ state: 'visible', timeout: 10_000 })
    await page.locator('[role="listbox"] [role="option"], [data-radix-select-viewport] [role="option"]').first().click()

    await page.getByRole('button', { name: /create map/i }).click()
    await expect(page).toHaveURL(/\/vsm/, { timeout: 10_000 })

    // The new VSM appears in the list
    await expect(page.getByText(UNIQUE)).toBeVisible({ timeout: 8_000 })
  })

  test('row dropdown has Open Canvas and Edit Details options', async ({ page }) => {
    const rows = page.locator('tbody tr')
    const count = await waitForRowsOrEmpty(page)
    test.skip(count === 0, 'No VSMs in list')

    await rows.first().locator('button').last().click()
    await expect(page.getByRole('menuitem', { name: /open canvas/i })).toBeVisible({ timeout: 5_000 })
    await expect(page.getByRole('menuitem', { name: /edit details/i })).toBeVisible()
  })

  test('Open Canvas shows React Flow canvas with toolbar', async ({ page }) => {
    const rows = page.locator('tbody tr')
    const count = await waitForRowsOrEmpty(page)
    test.skip(count === 0, 'No VSMs in list')

    // Click Open Canvas from dropdown
    await rows.first().locator('button').last().click()
    await page.getByRole('menuitem', { name: /open canvas/i }).click()

    // Canvas toolbar appears (Back button + Save button)
    await expect(page.getByRole('button', { name: /back/i })).toBeVisible({ timeout: 10_000 })
    await expect(page.getByRole('button', { name: /save/i })).toBeVisible()

    // React Flow canvas is rendered
    await expect(page.locator('.react-flow')).toBeVisible({ timeout: 10_000 })
  })

  test('Back button from canvas returns to VSM list', async ({ page }) => {
    const rows = page.locator('tbody tr')
    const count = await waitForRowsOrEmpty(page)
    test.skip(count === 0, 'No VSMs in list')

    await rows.first().locator('button').last().click()
    await page.getByRole('menuitem', { name: /open canvas/i }).click()
    await expect(page.getByRole('button', { name: /back/i })).toBeVisible({ timeout: 10_000 })

    await page.getByRole('button', { name: /back/i }).click()

    // Back to list view
    await expect(page.getByRole('heading', { name: /value stream maps/i })).toBeVisible({ timeout: 8_000 })
  })
})
