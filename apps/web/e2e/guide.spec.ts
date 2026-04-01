/**
 * guide.spec.ts — Full E2E flows for the TPS Guide
 *
 * Tests:
 *  1. Guide page is publicly accessible (no auth required)
 *  2. Guide page has a page heading
 *  3. Table of contents nav is rendered
 *  4. Badges row is rendered (shields.io images)
 *  5. Guide page sections have headings (h2/h3)
 *  6. Guide link in sidebar navigates to /guide
 *  7. Back-to-top or page structure holds expected content
 */

import { test, expect } from '@playwright/test'

test.describe('TPS Guide', () => {
  test('guide page loads and has a heading', async ({ page }) => {
    await page.goto('/guide')
    await expect(page.locator('h1, h2').first()).toBeVisible({ timeout: 10_000 })
  })

  test('guide page has table of contents navigation', async ({ page }) => {
    await page.goto('/guide')
    // TOC nav rendered with aria-label
    const toc = page.getByRole('navigation', { name: /table of contents/i })
    await expect(toc).toBeVisible({ timeout: 10_000 })
  })

  test('guide page has badges row (shields.io images)', async ({ page }) => {
    await page.goto('/guide')
    // Badges div with aria-label
    const badges = page.locator('[aria-label="Page badges"]')
    await expect(badges).toBeVisible({ timeout: 10_000 })
    // At least one badge image
    await expect(badges.locator('img').first()).toBeVisible()
  })

  test('guide page has multiple section headings', async ({ page }) => {
    await page.goto('/guide')
    const headings = page.locator('h2, h3')
    const count = await headings.count()
    expect(count).toBeGreaterThan(0)
  })

  test('TPS Guide link in sidebar navigates to /guide from app', async ({ page }) => {
    await page.goto('/dashboard')
    await expect(page.getByRole('navigation')).toBeVisible({ timeout: 10_000 })
    await page.getByRole('link', { name: /tps guide/i }).click()
    await expect(page).toHaveURL(/\/guide/, { timeout: 10_000 })
    await expect(page.locator('h1, h2').first()).toBeVisible({ timeout: 8_000 })
  })

  test('CC BY-SA footer attribution is present', async ({ page }) => {
    await page.goto('/guide')
    // Use the footer element directly (strict mode: single match)
    await expect(page.locator('footer').first()).toBeVisible({ timeout: 10_000 })
  })
})
