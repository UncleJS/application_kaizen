import { test, expect } from '@playwright/test'

test.describe('guide page', () => {
  test('guide page loads', async ({ page }) => {
    await page.goto('/guide')
    await expect(page).not.toHaveURL(/login/)
  })

  test('renders guide heading or content', async ({ page }) => {
    await page.goto('/guide')
    // Guide page should show a heading — name will vary
    await expect(page.getByRole('heading').first()).toBeVisible({ timeout: 10_000 })
  })

  test('guide content is non-empty', async ({ page }) => {
    await page.goto('/guide')
    const main = page.getByRole('main')
    await expect(main).toBeVisible()
    // Should have some text content
    const text = await main.textContent()
    expect((text ?? '').length).toBeGreaterThan(20)
  })
})
