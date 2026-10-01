import { afterAll, beforeAll, describe, expect, it } from 'bun:test'
import { apiDelete, apiGet, apiPost } from './helpers/client'
import { loginAsAdmin, TEST_TENANT_ID } from './helpers/auth'

describe('tenant isolation', () => {
  let tenant1Token: string
  let tenant2Token: string | null = null
  let adminUserId: number | null = null
  let tempTenantId: number | null = null
  let itemId: number | null = null

  beforeAll(async () => {
    tenant1Token = await loginAsAdmin()

    const me = await apiGet<{ sub: number }>('/auth/me', tenant1Token)
    expect(me.status).toBe(200)
    adminUserId = Number((me.body.data as { sub: number })?.sub ?? 0)
    expect(adminUserId).toBeGreaterThan(0)

    const slug = `tenant-isolation-${Date.now()}`
    const tenantCreate = await apiPost('/tenants', {
      name: 'Tenant Isolation Temp',
      slug,
    }, tenant1Token)
    expect(tenantCreate.status).toBe(201)
    tempTenantId = Number((tenantCreate.body.data as { id: number })?.id)
    expect(tempTenantId).toBeGreaterThan(0)

    const otherEmail = `iso-${Date.now()}@example.com`
    const otherPassword = 'guard-password-123'
    const otherUser = await apiPost('/users', {
      email: otherEmail,
      firstName: 'Other',
      lastName: 'Tenant',
      password: otherPassword,
      roleCode: 'admin',
      tenantId: tempTenantId,
    }, tenant1Token)
    expect(otherUser.status).toBe(201)

    const tenant2Login = await apiPost('/auth/login', {
      email: otherEmail,
      password: otherPassword,
      tenantId: tempTenantId,
    })
    expect(tenant2Login.status).toBe(200)
    tenant2Token = (tenant2Login.body.data as { token: string })?.token ?? null
    expect(typeof tenant2Token).toBe('string')

    const [usersRes, itemTypesRes, statusesRes] = await Promise.all([
      apiGet('/lookups/users', tenant1Token),
      apiGet('/lookups/item-types', tenant1Token),
      apiGet('/lookups/statuses?entityType=item', tenant1Token),
    ])

    const assigneeId = Number((usersRes.body.data as Array<{ id: number }>)?.[0]?.id ?? 0)
    const itemTypeId = Number((itemTypesRes.body.data as Array<{ id: number }>)?.[0]?.id ?? 0)
    const statusId = Number((statusesRes.body.data as Array<{ id: number }>)?.[0]?.id ?? 0)

    const itemCreate = await apiPost('/items', {
      title: `Isolation item ${Date.now()}`,
      itemTypeId,
      statusId,
      assignedTo: assigneeId,
    }, tenant1Token)

    expect(itemCreate.status).toBe(201)
    itemId = Number((itemCreate.body.data as { id: number })?.id)
    expect(itemId).toBeGreaterThan(0)
  })

  afterAll(async () => {
    if (itemId) await apiDelete(`/items/${itemId}`, tenant1Token)
    if (tempTenantId) await apiDelete(`/tenants/${tempTenantId}`, tenant1Token)
  })

  it('tenant B token cannot read tenant A item', async () => {
    expect(TEST_TENANT_ID).toBeGreaterThan(0)
    expect(itemId).toBeGreaterThan(0)
    const res = await apiGet(`/items/${itemId}`, tenant2Token ?? undefined)
    expect([403, 404]).toContain(res.status)
  })
})
