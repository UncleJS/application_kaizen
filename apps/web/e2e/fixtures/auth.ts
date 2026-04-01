/**
 * Playwright global setup — runs once before all specs.
 * Logs in as the super_admin test user and saves storageState to
 * e2e/.auth/user.json so all specs reuse the authenticated session.
 */

import { chromium, FullConfig } from '@playwright/test'
import path from 'path'
import fs from 'fs'

const BASE_URL = process.env.PLAYWRIGHT_BASE_URL ?? 'http://localhost:14850'
const API_URL  = process.env.NEXT_PUBLIC_API_URL  ?? 'http://localhost:14851'

const TENANT_ID       = Number(process.env.TEST_TENANT_ID ?? 1)
const ADMIN_EMAIL     = process.env.TEST_ADMIN_EMAIL ?? process.env.SUPER_ADMIN_EMAIL ?? 'admin@example.com'
const ADMIN_PASSWORD  = process.env.TEST_ADMIN_PASSWORD ?? process.env.SUPER_ADMIN_PASSWORD ?? 'replace_with_strong_password'
const AUTH_STATE_PATH = path.join(__dirname, '../.auth/user.json')

export default async function globalSetup(_config: FullConfig): Promise<void> {
  // Ensure .auth directory exists
  fs.mkdirSync(path.dirname(AUTH_STATE_PATH), { recursive: true })

  const browser = await chromium.launch()
  const context = await browser.newContext({ baseURL: BASE_URL })
  const page    = await context.newPage()

  // Navigate to login page and authenticate
  await page.goto('/login')

  // Fill login form — field selectors match the login page implementation
  await page.getByLabel(/email/i).fill(ADMIN_EMAIL)
  await page.getByLabel(/password/i).fill(ADMIN_PASSWORD)

  // If there's a tenantId field visible, fill it
  const tenantField = page.getByLabel(/tenant/i)
  if (await tenantField.isVisible()) {
    await tenantField.fill(String(TENANT_ID))
  }

  await page.getByRole('button', { name: /sign in|log in/i }).click()

  // Wait for redirect to authenticated area
  await page.waitForURL(url => !url.pathname.includes('/login'), { timeout: 15_000 })

  // Save authenticated browser state
  await context.storageState({ path: AUTH_STATE_PATH })

  await context.close()
  await browser.close()

  console.log(`✓ Playwright global setup: logged in as ${ADMIN_EMAIL}, saved storageState`)
}
