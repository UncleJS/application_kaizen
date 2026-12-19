/**
 * audit.spec.ts — Full E2E flows for 5S Audits
 *
 * Tests:
 *  1. 5S Audits page renders with "Audit Runs" and "Templates" tabs
 *  2. Templates tab shows template list / empty state
 *  3. "New Template" button navigates to /audit/templates/new
 *  4. Audit Runs tab shows runs list / empty state
 *  5. Create a new audit template via form
 *  6. Template appears in the list after creation
 *  7. Template row dropdown has View and Edit options
 *  8. Switching tabs retains page heading
 */

import { test, expect } from '@playwright/test'
import { waitForRowsOrEmpty } from './fixtures/list'

const UNIQUE = `e2e-audit-tpl-${Date.now()}`

test.describe('5S Audits', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/audit')
    await expect(
      page.getByRole('heading', { name: /5s audits/i })
    ).toBeVisible({ timeout: 10_000 })
  })

  test('page has 5S Audits heading and both tabs', async ({ page }) => {
    await expect(page.getByRole('heading', { name: /5s audits/i })).toBeVisible()
    await expect(page.getByRole('tab', { name: /audit runs/i })).toBeVisible()
    await expect(page.getByRole('tab', { name: /templates/i })).toBeVisible()
  })

  test('default tab is Audit Runs', async ({ page }) => {
    const runsTab = page.getByRole('tab', { name: /audit runs/i })
    await expect(runsTab).toHaveAttribute('aria-selected', 'true')
  })

  test('switching to Templates tab shows template content', async ({ page }) => {
    await page.getByRole('tab', { name: /templates/i }).click()
    // Either template rows, a table, or the New Template link is visible
    await expect(
      page.getByRole('link', { name: /new template/i }).first()
    ).toBeVisible({ timeout: 8_000 })
  })

  test('Templates tab has New Template button', async ({ page }) => {
    await page.getByRole('tab', { name: /templates/i }).click()
    await expect(page.getByRole('link', { name: /new template/i }).first()).toBeVisible({ timeout: 8_000 })
  })

  test('New Template button navigates to /audit/templates/new', async ({ page }) => {
    await page.getByRole('tab', { name: /templates/i }).click()
    await page.getByRole('link', { name: /new template/i }).first().click()
    await expect(page).toHaveURL(/\/audit\/templates\/new/, { timeout: 10_000 })
  })

  test('creates a new audit template and it appears in Templates list', async ({ page }) => {
    await page.getByRole('tab', { name: /templates/i }).click()
    await page.getByRole('link', { name: /new template/i }).first().click()
    await expect(page).toHaveURL(/\/audit\/templates\/new/, { timeout: 10_000 })

    // Target the Name field itself: a generic "first text input" can hit the
    // list page's search box while the route is still changing.
    await page.getByRole('textbox', { name: /^name/i }).fill(UNIQUE)

    await page.getByRole('button', { name: /create template/i }).click()
    await expect(page).toHaveURL(/\/audit/, { timeout: 10_000 })

    // Switch to Templates tab and verify it appears
    await page.getByRole('tab', { name: /templates/i }).click()
    await expect(page.getByText(UNIQUE)).toBeVisible({ timeout: 8_000 })
  })

  test('template row dropdown has View and Edit options', async ({ page }) => {
    await page.getByRole('tab', { name: /templates/i }).click()
    const rows = page.locator('tbody tr')
    const count = await waitForRowsOrEmpty(page)
    test.skip(count === 0, 'No templates in list')

    await rows.first().locator('button').last().click()
    await expect(page.getByRole('menuitem', { name: /view/i })).toBeVisible({ timeout: 5_000 })
    await expect(page.getByRole('menuitem', { name: /edit/i })).toBeVisible()
  })

  test('search on Templates tab filters by name', async ({ page }) => {
    await page.getByRole('tab', { name: /templates/i }).click()
    const input = page.getByPlaceholder(/search templates/i)
    await expect(input).toBeVisible({ timeout: 5_000 })
    await input.fill('zzz_no_match_xyz')
    const rows = page.locator('tbody tr')
    await expect(page.getByTestId('empty-state')).toBeVisible({ timeout: 5_000 })
    await expect(rows).toHaveCount(0)
    await input.clear()
  })
})
