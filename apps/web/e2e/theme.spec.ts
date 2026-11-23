/**
 * theme.spec.ts — dark default, light toggle, persistence, licence footer
 */

import { test, expect } from '@playwright/test'

test.describe('theme', () => {
  test('dark is the default and the toggle switches to light and back', async ({ page }) => {
    await page.goto('/dashboard')
    const html = page.locator('html')
    await expect(html).toHaveAttribute('data-theme', 'dark')

    const toggle = page.getByTestId('theme-toggle').first()
    await expect(toggle).toBeVisible({ timeout: 10_000 })
    await toggle.click()
    await expect(html).toHaveAttribute('data-theme', 'light')
    expect(await page.evaluate(() => localStorage.getItem('kaizen-theme'))).toBe('light')

    // The choice survives a reload (applied by the inline pre-paint script).
    await page.reload()
    await expect(html).toHaveAttribute('data-theme', 'light')

    await page.getByTestId('theme-toggle').first().click()
    await expect(html).toHaveAttribute('data-theme', 'dark')
  })

  test('the guide header has a theme toggle', async ({ page }) => {
    await page.goto('/guide')
    await expect(page.getByTestId('theme-toggle')).toBeVisible({ timeout: 10_000 })
  })

  test('the app shell shows the licence footer', async ({ page }) => {
    await page.goto('/dashboard')
    const footer = page.getByTestId('site-footer')
    await expect(footer).toBeVisible({ timeout: 10_000 })
    await expect(footer).toContainText('UncleJS')
    await expect(footer.getByRole('link', { name: /CC BY-SA 4\.0/ }))
      .toHaveAttribute('href', 'https://creativecommons.org/licenses/by-sa/4.0/')
  })
})
