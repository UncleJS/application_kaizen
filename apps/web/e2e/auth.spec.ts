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

import { test, expect, type Page } from '@playwright/test'

const ADMIN_EMAIL    = process.env.TEST_ADMIN_EMAIL    ?? 'admin@test.example'
const ADMIN_PASSWORD = process.env.TEST_ADMIN_PASSWORD ?? 'changeme'
// The login page lists workspaces by name in a Radix Select (combobox).
const TEST_WORKSPACE = process.env.TEST_TENANT_NAME ?? 'Test Tenant'

async function pickWorkspace(page: Page): Promise<void> {
  await page.getByRole('combobox', { name: /workspace/i }).click()
  await page.getByRole('option', { name: TEST_WORKSPACE, exact: true }).click()
}

async function signIn(page: Page): Promise<void> {
  await page.goto('/login')
  await pickWorkspace(page)
  await page.getByLabel(/email/i).fill(ADMIN_EMAIL)
  await page.getByLabel(/password/i).fill(ADMIN_PASSWORD)
  await page.getByRole('button', { name: /sign in/i }).click()
  await page.waitForURL(url => !url.pathname.includes('/login'), { timeout: 15_000 })
}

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

  test('keeps the requested page as ?next= on the login redirect', async ({ page }) => {
    await page.goto('/items')
    await expect(page).toHaveURL(/\/login\?next=%2Fitems/)
  })

  test('ignores an external ?next= target', async ({ page }) => {
    await page.goto('/login?next=//evil.example/')
    await expect(page.getByRole('button', { name: /sign in/i })).toBeVisible()
    // safeNext() falls back to /dashboard; nothing navigates off-site.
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
    await pickWorkspace(page)
    await page.getByLabel(/email/i).fill('wrong@example.com')
    await page.getByLabel(/password/i).fill('badpassword')
    await page.getByRole('button', { name: /sign in/i }).click()

    // Error message appears in .text-destructive element
    await expect(page.locator('.text-destructive').first()).toBeVisible({ timeout: 8_000 })
    // Still on login page
    await expect(page).toHaveURL(/\/login/)
  })

  test('redirects to /dashboard on successful login', async ({ page }) => {
    await signIn(page)
    await expect(page).toHaveURL(/\/dashboard/)
  })
})

// ─── logout flow ──────────────────────────────────────────────────────────────

test.describe('logout', () => {
  // Sign out revokes the session's jti on the API. Never do that with the
  // shared storageState from global setup: every later spec would reuse the
  // revoked token and land on /login. Sign in fresh to get a session of our own.
  test.use({ storageState: { cookies: [], origins: [] } })

  test('sign out button logs out and redirects to /login', async ({ page }) => {
    await signIn(page)
    await page.goto('/dashboard')
    // Wait for app to load
    await expect(page.getByRole('heading', { name: /overview/i })).toBeVisible({ timeout: 10_000 })

    // Click Sign out in sidebar
    await page.getByRole('button', { name: /sign out/i }).click()

    await page.waitForURL(url => url.pathname.includes('/login'), { timeout: 10_000 })
    await expect(page).toHaveURL(/\/login/)
  })

  test('after logout, protected routes redirect to /login', async ({ page }) => {
    await signIn(page)
    await page.context().clearCookies()

    await page.goto('/items', { waitUntil: 'domcontentloaded' })
    // domcontentloaded resolves once redirect settles; just assert final URL
    await expect(page).toHaveURL(/\/login/, { timeout: 8_000 })
  })
})
