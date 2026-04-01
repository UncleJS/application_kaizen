import { test, expect } from '@playwright/test'

test.describe('items page', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/items')
    await expect(page).not.toHaveURL(/login/)
  })

  test('renders items list table', async ({ page }) => {
    await expect(page.getByRole('table')).toBeVisible({ timeout: 10_000 })
  })

  test('table has column headers', async ({ page }) => {
    const headers = page.getByRole('columnheader')
    await expect(headers.first()).toBeVisible()
  })

  test('search input is present', async ({ page }) => {
    const search = page.getByPlaceholder(/search/i)
    await expect(search).toBeVisible()
  })

  test('new item button opens create form', async ({ page }) => {
    const newBtn = page.getByRole('button', { name: /new item|create|add/i })
    await expect(newBtn).toBeVisible()
    await newBtn.click()
    // Form or dialog should appear
    await expect(page.getByRole('dialog').or(page.getByRole('form'))).toBeVisible({ timeout: 5_000 })
  })

  test('sort columns work', async ({ page }) => {
    await expect(page.getByRole('table')).toBeVisible()
    // Click first sortable column header
    const firstHeader = page.getByRole('columnheader').first()
    await firstHeader.click()
    // Table should still be present (no crash)
    await expect(page.getByRole('table')).toBeVisible()
  })
})
