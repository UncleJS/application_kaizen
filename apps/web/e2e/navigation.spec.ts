import { test, expect } from '@playwright/test'

test.describe('navigation', () => {
  test('dashboard loads', async ({ page }) => {
    await page.goto('/')
    await expect(page).not.toHaveURL(/login/)
    // Sidebar should be visible
    await expect(page.getByRole('navigation')).toBeVisible()
  })

  test('sidebar contains main nav links', async ({ page }) => {
    await page.goto('/')
    const nav = page.getByRole('navigation')
    await expect(nav.getByRole('link', { name: /items/i })).toBeVisible()
    await expect(nav.getByRole('link', { name: /kaizen/i })).toBeVisible()
    await expect(nav.getByRole('link', { name: /kpi/i })).toBeVisible()
    await expect(nav.getByRole('link', { name: /vsm/i })).toBeVisible()
  })

  const routes = [
    { path: '/items',   heading: /items/i },
    { path: '/actions', heading: /actions/i },
    { path: '/rca',     heading: /root cause|rca/i },
    { path: '/waste',   heading: /waste/i },
    { path: '/kaizen',  heading: /kaizen/i },
    { path: '/a3',      heading: /a3/i },
    { path: '/kpis',    heading: /kpi/i },
    { path: '/audit',   heading: /audit/i },
    { path: '/vsm',     heading: /vsm|value stream/i },
  ]

  for (const { path, heading } of routes) {
    test(`${path} — page loads with heading`, async ({ page }) => {
      await page.goto(path)
      await expect(page).not.toHaveURL(/login/)
      await expect(page.getByRole('heading', { name: heading })).toBeVisible({ timeout: 10_000 })
    })
  }
})
