import { test, expect } from '@playwright/test'

// Auth specs run without storageState — override it per test
test.use({ storageState: { cookies: [], origins: [] } })

test.describe('authentication', () => {
  test('login page renders', async ({ page }) => {
    await page.goto('/login')
    await expect(page.getByRole('heading', { name: /sign in|log in|kaizen/i })).toBeVisible()
    await expect(page.getByLabel(/email/i)).toBeVisible()
    await expect(page.getByLabel(/password/i)).toBeVisible()
  })

  test('invalid credentials shows error', async ({ page }) => {
    await page.goto('/login')
    await page.getByLabel(/email/i).fill('wrong@example.com')
    await page.getByLabel(/password/i).fill('wrongpassword1')
    await page.getByRole('button', { name: /sign in|log in/i }).click()
    await expect(page.getByText(/invalid|incorrect|unauthorized/i)).toBeVisible({ timeout: 8_000 })
  })

  test('valid credentials redirect to dashboard', async ({ page }) => {
    const email    = process.env.TEST_ADMIN_EMAIL ?? process.env.SUPER_ADMIN_EMAIL ?? 'admin@example.com'
    const password = process.env.TEST_ADMIN_PASSWORD ?? process.env.SUPER_ADMIN_PASSWORD ?? 'replace_with_strong_password'
    const tenantId = process.env.TEST_TENANT_ID ?? '1'

    await page.goto('/login')
    await page.getByLabel(/email/i).fill(email)
    await page.getByLabel(/password/i).fill(password)

    const tenantField = page.getByLabel(/tenant/i)
    if (await tenantField.isVisible()) {
      await tenantField.fill(tenantId)
    }

    await page.getByRole('button', { name: /sign in|log in/i }).click()
    await page.waitForURL(url => !url.pathname.includes('/login'), { timeout: 15_000 })
    expect(page.url()).not.toContain('/login')
  })

  test('protected route redirects unauthenticated user', async ({ page }) => {
    await page.goto('/items')
    // Should redirect to /login (or show login page)
    await expect(page).toHaveURL(/login/, { timeout: 10_000 })
  })
})
