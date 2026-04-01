import { test, expect } from '@playwright/test'

test.describe('vsm page', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/vsm')
    await expect(page).not.toHaveURL(/login/)
  })

  test('renders VSM map list heading', async ({ page }) => {
    await expect(page.getByRole('heading', { name: /vsm|value stream/i })).toBeVisible()
  })

  test('table or empty state is visible', async ({ page }) => {
    const table     = page.getByRole('table')
    const emptyText = page.getByText(/no map|no vsm|empty/i)
    await expect(table.or(emptyText)).toBeVisible({ timeout: 10_000 })
  })

  test('new VSM map button is present', async ({ page }) => {
    const btn = page.getByRole('button', { name: /new map|create|add/i })
    await expect(btn).toBeVisible()
  })

  test('clicking a VSM row opens React Flow canvas', async ({ page }) => {
    const rows = page.getByRole('row')
    const count = await rows.count()
    if (count <= 1) {
      test.skip(true, 'No VSM rows to click — add seed data for VSM maps')
      return
    }
    // Click the map name link or row
    await rows.nth(1).getByRole('button').first().click()
    // React Flow canvas container should appear
    await expect(
      page.locator('.react-flow')
        .or(page.locator('[data-testid="vsm-canvas"]'))
        .or(page.getByRole('region', { name: /canvas/i }))
    ).toBeVisible({ timeout: 10_000 })
  })
})
