import { test, expect } from '@playwright/test'

test.describe('kpis page', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/kpis')
    await expect(page).not.toHaveURL(/login/)
  })

  test('renders KPI list', async ({ page }) => {
    await expect(page.getByRole('heading', { name: /kpi/i })).toBeVisible()
  })

  test('table or empty state is visible', async ({ page }) => {
    const table     = page.getByRole('table')
    const emptyText = page.getByText(/no kpi|empty/i)
    await expect(table.or(emptyText)).toBeVisible({ timeout: 10_000 })
  })

  test('clicking a KPI row opens the trend chart panel', async ({ page }) => {
    const rows = page.getByRole('row')
    const count = await rows.count()
    // Skip if no data rows
    if (count <= 1) {
      test.skip(true, 'No KPI rows to click — add seed data for KPIs')
      return
    }
    await rows.nth(1).click()
    // Chart panel / details panel should become visible
    await expect(
      page.getByRole('region', { name: /trend|chart|detail/i })
        .or(page.locator('[data-testid="kpi-chart"]'))
        .or(page.locator('.recharts-wrapper'))
    ).toBeVisible({ timeout: 8_000 })
  })

  test('new KPI button is present', async ({ page }) => {
    const btn = page.getByRole('button', { name: /new kpi|create|add/i })
    await expect(btn).toBeVisible()
  })
})
