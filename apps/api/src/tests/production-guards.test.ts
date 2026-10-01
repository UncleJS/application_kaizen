import { describe, it, expect } from 'bun:test'
import { apiDelete, apiGet, apiPatch, apiPost } from './helpers/client'
import { TEST_TENANT_ID, loginAsAdmin } from './helpers/auth'

const API = process.env.API_URL ?? 'http://localhost:14851'

describe('production guards', () => {
  it('sets an httpOnly session cookie on login', async () => {
    const token = await loginAsAdmin()
    const res = await fetch(`${API}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: process.env.TEST_ADMIN_EMAIL ?? process.env.SUPER_ADMIN_EMAIL ?? 'admin@example.com',
        password: process.env.TEST_ADMIN_PASSWORD ?? process.env.SUPER_ADMIN_PASSWORD ?? 'replace_with_strong_password',
        tenantId: TEST_TENANT_ID,
      }),
    })
    const cookie = res.headers.get('set-cookie') ?? ''
    expect(res.status).toBe(200)
    expect(cookie).toContain('kaizen_session=')
    expect(cookie.toLowerCase()).toContain('httponly')
    expect(token.length).toBeGreaterThan(10)
  })

  it('rejects a tenant admin assigning super_admin', async () => {
    const superToken = await loginAsAdmin()
    const email = `guard-admin-${Date.now()}@example.com`
    const password = 'guard-password-123'
    const created = await apiPost('/users', {
      email,
      firstName: 'Guard',
      lastName: 'Admin',
      password,
      roleCode: 'admin',
    }, superToken)
    expect(created.status).toBe(201)

    const login = await apiPost<{ token: string }>('/auth/login', {
      email,
      password,
      tenantId: TEST_TENANT_ID,
    })
    expect(login.status).toBe(200)
    const adminToken = login.body.data?.token ?? ''

    const escalated = await apiPost('/users', {
      email: `guard-root-${Date.now()}@example.com`,
      firstName: 'No',
      lastName: 'Way',
      password: 'guard-password-123',
      roleCode: 'super_admin',
    }, adminToken)
    expect(escalated.status).toBe(403)

    await apiDelete(`/users/${(created.body.data as { userId?: number })?.userId}`, superToken)
  })

  it('invalidates the previous token after a password change', async () => {
    const superToken = await loginAsAdmin()
    const email = `guard-pass-${Date.now()}@example.com`
    const password = 'guard-password-123'
    const created = await apiPost<{ userId: number }>('/users', {
      email,
      firstName: 'Guard',
      lastName: 'Pass',
      password,
      roleCode: 'contributor',
    }, superToken)
    expect(created.status).toBe(201)
    const userId = created.body.data?.userId
    expect(typeof userId).toBe('number')

    const login = await apiPost<{ token: string }>('/auth/login', {
      email, password, tenantId: TEST_TENANT_ID,
    })
    const oldToken = login.body.data?.token ?? ''
    const changed = await apiPatch(`/users/${userId}/password`, {
      newPassword: 'guard-password-456',
    }, superToken)
    expect(changed.status).toBe(200)

    const me = await apiGet('/auth/me', oldToken)
    expect(me.status).toBe(401)
    await apiDelete(`/users/${userId}`, superToken)
  })

  it('refuses to archive a system lookup row', async () => {
    const token = await loginAsAdmin()
    const list = await apiGet<Array<{ id: number; isSystem: boolean }>>('/lookups/manage/priorities', token)
    expect(list.status).toBe(200)
    const system = (list.body.data ?? []).find(row => row.isSystem)
    expect(system).toBeTruthy()
    const archived = await apiDelete(`/lookups/manage/priorities/${system!.id}`, token)
    expect(archived.status).toBe(403)
  })

  it('GET /dashboard/stats returns a window', async () => {
    const token = await loginAsAdmin()
    const { status, body } = await apiGet<{ windowDays: number }>('/dashboard/stats?days=30', token)
    expect(status).toBe(200)
    expect(body.success).toBe(true)
    expect(body.data?.windowDays).toBe(30)
  })

  it('GET /actions?overdue=true returns a list', async () => {
    const token = await loginAsAdmin()
    const { status, body } = await apiGet('/actions?overdue=true', token)
    expect(status).toBe(200)
    expect(body.success).toBe(true)
    expect(Array.isArray(body.data)).toBe(true)
  })
})
