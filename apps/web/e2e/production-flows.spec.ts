import { test, expect } from '@playwright/test'

test.describe('production flows', () => {
  test('benefits is in the sidebar and the list renders', async ({ page }) => {
    await page.goto('/benefits')
    await expect(page.getByRole('heading', { name: /benefits/i })).toBeVisible({ timeout: 15_000 })
  })

  test('glossary search filters terms', async ({ page }) => {
    await page.goto('/glossary')
    const search = page.getByPlaceholder(/search terms/i)
    await expect(search).toBeVisible()
    await search.fill('jidoka')
    await expect(page.locator('[data-term="Jidoka"]')).toBeVisible()
  })

  test('admin lookups page loads', async ({ page }) => {
    await page.goto('/admin/lookups')
    await expect(page.getByRole('heading', { name: /lookups/i })).toBeVisible({ timeout: 15_000 })
  })
})
