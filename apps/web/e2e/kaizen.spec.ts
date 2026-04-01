import { test, expect } from '@playwright/test'

test.describe('kaizen page', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/kaizen')
    await expect(page).not.toHaveURL(/login/)
  })

  test('renders kaizen events list', async ({ page }) => {
    await expect(page.getByRole('heading', { name: /kaizen/i })).toBeVisible()
  })

  test('table or empty state is visible', async ({ page }) => {
    const table     = page.getByRole('table')
    const emptyText = page.getByText(/no kaizen|no events|empty/i)
    await expect(table.or(emptyText)).toBeVisible({ timeout: 10_000 })
  })

  test('new kaizen button is present', async ({ page }) => {
    const btn = page.getByRole('button', { name: /new kaizen|create|add/i })
    await expect(btn).toBeVisible()
  })

  test('row actions menu is accessible', async ({ page }) => {
    const rows = page.getByRole('row')
    const count = await rows.count()
    if (count > 1) {
      // Click the first data row's action trigger (ellipsis / more button)
      const actionBtn = rows.nth(1).getByRole('button')
      await actionBtn.first().click()
      // A menu or popover should appear
      await expect(page.getByRole('menu').or(page.getByRole('dialog'))).toBeVisible({ timeout: 5_000 })
    }
  })
})
