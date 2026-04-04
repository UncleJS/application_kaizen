/**
 * Login helper — returns a Bearer token for use in API tests.
 * Reads credentials from env vars; falls back to safe defaults for dev use.
 */

import { apiPost } from './client'

export type LoginResult = {
  token: string
  user: { id: number; email: string; tenantId: number; roleCode: string }
}

export const TEST_TENANT_ID = Number(process.env.TEST_TENANT_ID ?? 1)
export const TEST_ADMIN_EMAIL = process.env.TEST_ADMIN_EMAIL ?? process.env.SUPER_ADMIN_EMAIL ?? 'admin@example.com'
export const TEST_ADMIN_PASSWORD = process.env.TEST_ADMIN_PASSWORD ?? process.env.SUPER_ADMIN_PASSWORD ?? 'replace_with_strong_password'
export const TEST_USER_EMAIL = process.env.TEST_USER_EMAIL ?? 'contributor@example.com'
export const TEST_USER_PASSWORD = process.env.TEST_USER_PASSWORD ?? 'replace_with_test_password'
export const TEST_VIEWER_EMAIL = process.env.TEST_VIEWER_EMAIL ?? 'viewer@example.com'
export const TEST_VIEWER_PASSWORD = process.env.TEST_VIEWER_PASSWORD ?? 'replace_with_test_password'
export const TEST_MANAGER_EMAIL = process.env.TEST_MANAGER_EMAIL ?? 'manager@example.com'
export const TEST_MANAGER_PASSWORD = process.env.TEST_MANAGER_PASSWORD ?? 'replace_with_test_password'

/** Login as the super_admin test user. Returns a Bearer token. */
export async function loginAsAdmin(): Promise<string> {
  const { status, body } = await apiPost<LoginResult>('/auth/login', {
    email:    TEST_ADMIN_EMAIL,
    password: TEST_ADMIN_PASSWORD,
    tenantId: TEST_TENANT_ID,
  })

  if (status !== 200 || !body.success || !body.data?.token) {
    throw new Error(
      `Admin login failed (status=${status}): ${body.error?.message ?? JSON.stringify(body)}`,
    )
  }

  return body.data.token
}

/** Login as the contributor test user. Returns a Bearer token. */
export async function loginAsContributor(): Promise<string> {
  const { status, body } = await apiPost<LoginResult>('/auth/login', {
    email:    TEST_USER_EMAIL,
    password: TEST_USER_PASSWORD,
    tenantId: TEST_TENANT_ID,
  })

  if (status !== 200 || !body.success || !body.data?.token) {
    throw new Error(
      `Contributor login failed (status=${status}): ${body.error?.message ?? JSON.stringify(body)}`,
    )
  }

  return body.data.token
}

/** Login as the viewer test user. Returns a Bearer token. */
export async function loginAsViewer(): Promise<string> {
  const { status, body } = await apiPost<LoginResult>('/auth/login', {
    email:    TEST_VIEWER_EMAIL,
    password: TEST_VIEWER_PASSWORD,
    tenantId: TEST_TENANT_ID,
  })

  if (status !== 200 || !body.success || !body.data?.token) {
    throw new Error(
      `Viewer login failed (status=${status}): ${body.error?.message ?? JSON.stringify(body)}`,
    )
  }

  return body.data.token
}

/** Login as the manager test user. Returns a Bearer token. */
export async function loginAsManager(): Promise<string> {
  const { status, body } = await apiPost<LoginResult>('/auth/login', {
    email:    TEST_MANAGER_EMAIL,
    password: TEST_MANAGER_PASSWORD,
    tenantId: TEST_TENANT_ID,
  })

  if (status !== 200 || !body.success || !body.data?.token) {
    throw new Error(
      `Manager login failed (status=${status}): ${body.error?.message ?? JSON.stringify(body)}`,
    )
  }

  return body.data.token
}
