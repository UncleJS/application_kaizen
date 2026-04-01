import { test, expect } from '@playwright/test'

test.describe('audit page', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/audit')
    await expect(page).not.toHaveURL(/login/)
  })

  test('renders audit heading', async ({ page }) => {
    await expect(page.getByRole('heading', { name: /audit/i })).toBeVisible()
  })

  test('tabs are visible', async ({ page }) => {
    const tabs = page.getByRole('tablist')
    await expect(tabs).toBeVisible({ timeout: 10_000 })
  })

  test('Audit Runs tab is active by default', async ({ page }) => {
    // First tab or "Runs" tab should be selected
    const activeTab = page.getByRole('tab', { selected: true })
    await expect(activeTab).toBeVisible()
    const tabText = await activeTab.textContent()
    expect(tabText?.toLowerCase()).toMatch(/run|template/)
  })

  test('switching to Templates tab shows templates content', async ({ page }) => {
    const templatesTab = page.getByRole('tab', { name: /template/i })
    await expect(templatesTab).toBeVisible()
    await templatesTab.click()
    await expect(templatesTab).toHaveAttribute('aria-selected', 'true')
    // Content panel for templates should be visible
    await expect(page.getByRole('tabpanel')).toBeVisible()
  })

  test('new button is present on Runs tab', async ({ page }) => {
    const runsTab = page.getByRole('tab', { name: /run/i })
    if (await runsTab.isVisible()) {
      await runsTab.click()
    }
    await expect(page.getByRole('button', { name: /new|create|start/i })).toBeVisible()
  })
})
