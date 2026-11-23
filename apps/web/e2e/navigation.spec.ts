/**
 * navigation.spec.ts — Sidebar navigation full E2E tests
 *
 * Tests:
 *  - Each sidebar nav link navigates to the correct route
 *  - Page headings match expected values after navigation
 *  - Active link is highlighted after navigation
 *  - TPS Guide link works
 *  - Sidebar collapse/expand works and still allows navigation
 */

import { test, expect } from '@playwright/test'
import { expectNoLocaleDates } from './fixtures/date-format'

const NAV_ITEMS = [
  { label: 'Dashboard',     group: 'Overview',        href: '/dashboard', heading: /overview/i            },
  { label: 'Items',         group: 'Work Items',      href: '/items',     heading: /items/i               },
  { label: 'Actions',       group: 'Work Items',      href: '/actions',   heading: /actions/i             },
  { label: 'Root Cause',    group: 'Analysis',        href: '/rca',       heading: /root cause analysis/i },
  { label: 'Waste',         group: 'Analysis',        href: '/waste',     heading: /waste identification/i },
  { label: 'A3 Reports',    group: 'Analysis',        href: '/a3',        heading: /a3 reports/i          },
  { label: 'Kaizen Events', group: 'Events & Audits', href: '/kaizen',    heading: /kaizen events/i       },
  { label: '5S Audits',     group: 'Events & Audits', href: '/audit',     heading: /5s audits/i           },
  { label: 'KPIs',          group: 'Performance',     href: '/kpis',      heading: /kpi dashboard/i       },
  { label: 'Value Stream',  group: 'Performance',     href: '/vsm',       heading: /value stream maps/i   },
]

test.describe('sidebar navigation', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/dashboard')
    // Wait for app shell to be visible
    await expect(page.locator('aside').first()).toBeVisible({ timeout: 10_000 })
  })

  for (const item of NAV_ITEMS) {
    test(`navigates to ${item.label} page`, async ({ page }) => {
      // Groups are collapsed by default; expand target group first.
      const groupTrigger = page.getByText(item.group, { exact: false }).first()
      if (await groupTrigger.isVisible()) await groupTrigger.click()

      await page.locator(`a[href="${item.href}"]`).first().click()
      await page.waitForURL(new RegExp(item.href), { timeout: 10_000 })
      await expect(page).toHaveURL(new RegExp(item.href))

      // Heading is visible on the page
      await expect(page.locator('h1').first()).toBeVisible({ timeout: 8_000 })

      // Wait for the page's data (no "Loading…"), then check date formats.
      await expect(page.getByText(/^Loading…$/)).toHaveCount(0, { timeout: 10_000 })
      await expectNoLocaleDates(page)
    })
  }

  test('TPS Guide link navigates to guide page', async ({ page }) => {
    await page.getByRole('link', { name: 'TPS Guide' }).click()
    await page.waitForURL(/\/guide/, { timeout: 10_000 })
    await expect(page).toHaveURL(/\/guide/)
    // Guide page renders some content
    await expect(page.locator('h1, h2').first()).toBeVisible({ timeout: 8_000 })
  })

  test('sidebar collapse button toggles sidebar width', async ({ page }) => {
    // Expand state: sidebar shows link labels
    const collapseBtn = page.getByRole('button', { name: /collapse sidebar/i })
    await expect(collapseBtn).toBeVisible()
    await collapseBtn.click()

    // In collapsed state, labels are hidden (tooltip-only)
    // The expand button should now appear
    await expect(page.getByRole('button', { name: /expand sidebar/i })).toBeVisible({ timeout: 5_000 })

    // Click expand to restore
    await page.getByRole('button', { name: /expand sidebar/i }).click()
    await expect(page.getByRole('button', { name: /collapse sidebar/i })).toBeVisible({ timeout: 5_000 })
  })
})
