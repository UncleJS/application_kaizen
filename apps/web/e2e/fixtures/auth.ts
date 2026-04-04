/**
 * Playwright global setup — runs once before all specs.
 * Logs in via direct API call (POST /auth/login) and saves the JWT token
 * + storageState to e2e/.auth/user.json so all specs reuse the session.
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

  // ── Step 1: Get JWT token via direct API call ──────────────────────────────
  const loginRes = await fetch(`${API_URL}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: ADMIN_EMAIL, password: ADMIN_PASSWORD, tenantId: TENANT_ID }),
  })

  if (!loginRes.ok) {
    const body = await loginRes.text()
    throw new Error(`Login API failed (${loginRes.status}): ${body}`)
  }

  const { data } = await loginRes.json() as { data: { token: string; user: unknown } }
  const token = data.token

  // ── Step 2: Open browser, inject token into localStorage, verify session ───
  const browser = await chromium.launch()
  const context = await browser.newContext({ baseURL: BASE_URL })
  const page    = await context.newPage()

  // Navigate to the app first so we can set localStorage on the correct origin
  await page.goto('/login', { waitUntil: 'domcontentloaded', timeout: 60_000 })

  // Inject JWT into localStorage so the api.ts tokenStore picks it up
  await page.evaluate((t) => localStorage.setItem('kaizen_token', t), token)

  // Navigate to dashboard — auth-context will call /auth/me with the token
  await page.goto('/dashboard', { waitUntil: 'domcontentloaded', timeout: 60_000 })
  await page.waitForURL(url => !url.pathname.includes('/login'), { timeout: 15_000 })
  // Wait for DOM to be ready — networkidle is too strict when the app has background polling
  await page.waitForLoadState('domcontentloaded', { timeout: 15_000 })

  // Save authenticated browser state (localStorage + cookies)
  await context.storageState({ path: AUTH_STATE_PATH })

  await context.close()
  await browser.close()

  console.log(`✓ Playwright global setup: logged in as ${ADMIN_EMAIL}, saved storageState`)
}
