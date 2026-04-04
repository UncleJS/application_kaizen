import { test, expect } from '@playwright/test'

test.describe('domain module smoke coverage', () => {
  test('Actions list and new form render', async ({ page }) => {
    await page.goto('/actions', { waitUntil: 'domcontentloaded' })
    await expect(page.getByRole('heading', { name: /actions/i })).toBeVisible({ timeout: 10_000 })

    await page.goto('/actions/new', { waitUntil: 'domcontentloaded' })
    await expect(page.getByRole('heading', { name: /new action/i })).toBeVisible({ timeout: 10_000 })
    await expect(page.locator('label', { hasText: /title/i })).toBeVisible()
    await expect(page.getByRole('button', { name: /create action/i })).toBeVisible()
  })

  test('RCA list and new form render', async ({ page }) => {
    await page.goto('/rca', { waitUntil: 'domcontentloaded' })
    await expect(page.getByRole('heading', { name: /root cause analysis/i })).toBeVisible({ timeout: 10_000 })

    await page.goto('/rca/new', { waitUntil: 'domcontentloaded' })
    await expect(page.getByRole('heading', { name: /new root cause analysis/i })).toBeVisible({ timeout: 10_000 })
    await expect(page.locator('label', { hasText: /problem statement/i })).toBeVisible()
    await expect(page.getByRole('button', { name: /create rca/i })).toBeVisible()
  })

  test('Waste list and new form render', async ({ page }) => {
    await page.goto('/waste', { waitUntil: 'domcontentloaded' })
    await expect(page.getByRole('heading', { name: /waste identification/i })).toBeVisible({ timeout: 10_000 })

    await page.goto('/waste/new', { waitUntil: 'domcontentloaded' })
    await expect(page.getByRole('heading', { name: /log waste observation/i })).toBeVisible({ timeout: 10_000 })
    await expect(page.locator('label', { hasText: /description/i })).toBeVisible()
    await expect(page.getByRole('button', { name: /log observation/i })).toBeVisible()
  })

  test('A3 list and new form render', async ({ page }) => {
    await page.goto('/a3', { waitUntil: 'domcontentloaded' })
    await expect(page.getByRole('heading', { name: /a3 reports/i })).toBeVisible({ timeout: 10_000 })

    await page.goto('/a3/new', { waitUntil: 'domcontentloaded' })
    await expect(page.getByRole('heading', { name: /new a3 report/i })).toBeVisible({ timeout: 10_000 })
    await expect(page.locator('label', { hasText: /title/i })).toBeVisible()
    await expect(page.getByRole('button', { name: /create a3/i })).toBeVisible()
  })
})
