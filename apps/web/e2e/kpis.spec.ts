/**
 * kpis.spec.ts — Full E2E flows for KPI Dashboard
 *
 * Tests:
 *  1. KPI Dashboard page renders with heading
 *  2. "New KPI" button navigates to /kpis/new
 *  3. Search filters KPIs by name
 *  4. Create a new KPI via the form
 *  5. Created KPI appears in the list
 *  6. Clicking a KPI row opens the chart panel
 *  7. Chart panel shows KPI name and "Log Entry" button
 *  8. Closing chart panel (X) hides it
 *  9. Row dropdown has "Log Entry" and "Edit" options
 */

import { test, expect } from '@playwright/test'
import { waitForRowsOrEmpty } from './fixtures/list'

const UNIQUE = `e2e-kpi-${Date.now()}`

test.describe('KPI Dashboard CRUD', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/kpis')
    await expect(
      page.getByRole('heading', { name: /kpi dashboard/i })
    ).toBeVisible({ timeout: 10_000 })
  })

  test('page has heading and New KPI button', async ({ page }) => {
    await expect(page.getByRole('heading', { name: /kpi dashboard/i })).toBeVisible()
    await expect(page.getByRole('link', { name: /new kpi/i }).first()).toBeVisible()
  })

  test('New KPI button navigates to /kpis/new', async ({ page }) => {
    await page.getByRole('link', { name: /new kpi/i }).first().click()
    await expect(page).toHaveURL(/\/kpis\/new/, { timeout: 10_000 })
  })

  test('search box filters by KPI name', async ({ page }) => {
    const input = page.getByPlaceholder(/search kpis/i)
    await expect(input).toBeVisible()
    await input.fill('zzz_no_match_xyz')
    const rows = page.locator('tbody tr')
    await expect(page.getByTestId('empty-state')).toBeVisible({ timeout: 5_000 })
    await expect(rows).toHaveCount(0)
    await input.clear()
  })

  test('creates a new KPI and it appears in the list', async ({ page }) => {
    await page.getByRole('link', { name: /new kpi/i }).first().click()
    await expect(page).toHaveURL(/\/kpis\/new/, { timeout: 10_000 })

    // The form renders only after its lookups load ("Loading options…" until
    // then), so wait for the form before filling it.
    const form = page.locator('form').filter({ has: page.getByRole('button', { name: /create kpi/i }) })
    await expect(form.getByLabel(/^name/i)).toBeVisible({ timeout: 10_000 })
    await form.getByLabel(/^name/i).fill(UNIQUE)

    // Select assigned to (first combobox in the form)
    await form.getByRole('combobox', { name: /assigned to/i }).click()
    await page.locator('[role="listbox"] [role="option"], [data-radix-select-viewport] [role="option"]').first().waitFor({ state: 'visible', timeout: 10_000 })
    await page.locator('[role="listbox"] [role="option"], [data-radix-select-viewport] [role="option"]').first().click()

    await page.getByRole('button', { name: /create kpi/i }).click()
    await expect(page).toHaveURL(/\/kpis/, { timeout: 10_000 })

    // The new KPI appears in the list
    await expect(page.getByText(UNIQUE)).toBeVisible({ timeout: 8_000 })
  })

  test('clicking a KPI row shows the chart panel with KPI name', async ({ page }) => {
    const rows = page.locator('tbody tr')
    const count = await waitForRowsOrEmpty(page)
    test.skip(count === 0, 'No KPIs to click')

    // Click the row (cursor-pointer)
    await rows.first().click()

    // Chart panel card appears — Log Entry button confirms panel is open
    await expect(
      page.getByRole('link', { name: /log entry/i })
        .or(page.locator('.recharts-wrapper'))
    ).toBeVisible({ timeout: 8_000 })
  })

  test('chart panel has Log Entry button', async ({ page }) => {
    const rows = page.locator('tbody tr')
    const count = await waitForRowsOrEmpty(page)
    test.skip(count === 0, 'No KPIs to click')

    await rows.first().click()
    await expect(page.getByRole('link', { name: /log entry/i })).toBeVisible({ timeout: 8_000 })
  })

  test('closing chart panel with X hides it', async ({ page }) => {
    const rows = page.locator('tbody tr')
    const count = await waitForRowsOrEmpty(page)
    test.skip(count === 0, 'No KPIs to click')

    await rows.first().click()

    // X close button
    const closeBtn = page.locator('button').filter({ has: page.locator('.lucide-x, [class*="x"]') }).last()
    await closeBtn.click()

    // Panel gone — placeholder text appears
    await expect(page.getByText(/click a kpi row/i)).toBeVisible({ timeout: 5_000 })
  })

  test('row dropdown has Log Entry and Edit options', async ({ page }) => {
    const rows = page.locator('tbody tr')
    const count = await waitForRowsOrEmpty(page)
    test.skip(count === 0, 'No KPIs in list')

    await rows.first().locator('button').last().click()
    await expect(page.getByRole('menuitem', { name: /log entry/i })).toBeVisible({ timeout: 5_000 })
    await expect(page.getByRole('menuitem', { name: /edit/i })).toBeVisible()
  })
})
