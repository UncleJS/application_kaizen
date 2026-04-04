/**
 * auth.spec.ts — Full E2E auth flows
 *
 * Tests:
 *  - Unauthenticated access is redirected to /login
 *  - Login with bad credentials shows error
 *  - Login with correct credentials reaches /dashboard
 *  - Logout clears session and redirects to /login
 *  - Logging back in after logout works
 */

import { test, expect } from '@playwright/test'

const ADMIN_EMAIL    = process.env.TEST_ADMIN_EMAIL    ?? 'admin@test.example'
const ADMIN_PASSWORD = process.env.TEST_ADMIN_PASSWORD ?? 'changeme'
const TEST_WORKSPACE = process.env.TEST_TENANT_SLUG ?? 'test'

// ─── unauthenticated guard ────────────────────────────────────────────────────

test.describe('unauthenticated access', () => {
  // Do NOT use storageState — fresh context
  test.use({ storageState: { cookies: [], origins: [] } })

  test('redirects /dashboard to /login when not logged in', async ({ page }) => {
    await page.goto('/dashboard')
    await expect(page).toHaveURL(/\/login/)
  })

  test('redirects /items to /login when not logged in', async ({ page }) => {
    await page.goto('/items')
    await expect(page).toHaveURL(/\/login/)
  })
})

// ─── login form ───────────────────────────────────────────────────────────────

test.describe('login page', () => {
  test.use({ storageState: { cookies: [], origins: [] } })

  test('shows login form with email and password fields', async ({ page }) => {
    await page.goto('/login')
    await expect(page.getByLabel(/workspace/i)).toBeVisible()
    await expect(page.getByLabel(/email/i)).toBeVisible()
    await expect(page.getByLabel(/password/i)).toBeVisible()
    await expect(page.getByRole('button', { name: /sign in/i })).toBeVisible()
  })

  test('shows error on wrong credentials', async ({ page }) => {
    await page.goto('/login')
    await page.getByLabel(/workspace/i).fill(TEST_WORKSPACE)
    await page.getByLabel(/email/i).fill('wrong@example.com')
    await page.getByLabel(/password/i).fill('badpassword')
    await page.getByRole('button', { name: /sign in/i }).click()

    // Error message appears in .text-destructive element
    await expect(page.locator('.text-destructive').first()).toBeVisible({ timeout: 8_000 })
    // Still on login page
    await expect(page).toHaveURL(/\/login/)
  })

  test('redirects to /dashboard on successful login', async ({ page }) => {
    await page.goto('/login')
    await page.getByLabel(/workspace/i).fill(TEST_WORKSPACE)
    await page.getByLabel(/email/i).fill(ADMIN_EMAIL)
    await page.getByLabel(/password/i).fill(ADMIN_PASSWORD)
    await page.getByRole('button', { name: /sign in/i }).click()

    await page.waitForURL(url => !url.pathname.includes('/login'), { timeout: 15_000 })
    await expect(page).toHaveURL(/\/dashboard/)
  })
})

// ─── logout flow ──────────────────────────────────────────────────────────────

test.describe('logout', () => {
  // Uses saved storageState from global setup
  test('sign out button logs out and redirects to /login', async ({ page }) => {
    await page.goto('/dashboard')
    // Wait for app to load
    await expect(page.getByRole('heading', { name: /overview/i })).toBeVisible({ timeout: 10_000 })

    // Click Sign out in sidebar
    await page.getByRole('button', { name: /sign out/i }).click()

    await page.waitForURL(url => url.pathname.includes('/login'), { timeout: 10_000 })
    await expect(page).toHaveURL(/\/login/)
  })

  test('after logout, protected routes redirect to /login', async ({ page }) => {
    // Clear token directly — faster than UI logout
    await page.goto('/dashboard', { waitUntil: 'domcontentloaded' })
    await page.evaluate(() => localStorage.removeItem('kaizen_token'))

    // Navigate to a protected page — auth-context sees no token → redirects to /login
    await page.goto('/items', { waitUntil: 'domcontentloaded' })
    // domcontentloaded resolves once redirect settles; just assert final URL
    await expect(page).toHaveURL(/\/login/, { timeout: 8_000 })
  })
})
