import { describe, it, expect, beforeAll, afterAll } from 'bun:test'
import { apiGet, apiPost, apiDelete } from './helpers/client'
import { loginAsAdmin, loginAsContributor, TEST_TENANT_ID } from './helpers/auth'

type Tenant = { id: number; name: string; slug: string; [k: string]: unknown }

describe('tenants', () => {
  let adminToken: string
  let contribToken: string
  let createdTenantId: number | null = null

  beforeAll(async () => {
    [adminToken, contribToken] = await Promise.all([loginAsAdmin(), loginAsContributor()])
  })

  afterAll(async () => {
    if (createdTenantId) await apiDelete(`/tenants/${createdTenantId}`, adminToken)
  })

  describe('super_admin access', () => {
    it('GET /tenants — super_admin can list all tenants', async () => {
      const { status, body } = await apiGet('/tenants', adminToken)
      expect(status).toBe(200)
      expect(body.success).toBe(true)
      expect(Array.isArray(body.data)).toBe(true)
      // Test tenant must be present
      const list = body.data as Tenant[]
      expect(list.some(t => t.id === TEST_TENANT_ID)).toBe(true)
    })

    it('GET /tenants/:id — super_admin can read tenant', async () => {
      const { status, body } = await apiGet(`/tenants/${TEST_TENANT_ID}`, adminToken)
      expect(status).toBe(200)
      expect((body.data as Tenant).id).toBe(TEST_TENANT_ID)
    })

    it('POST /tenants — super_admin can create tenant', async () => {
      const slug = `test-temp-${Date.now()}`
      const { status, body } = await apiPost('/tenants', {
        name: 'Temp Tenant',
        slug,
      }, adminToken)
      expect(status).toBe(201)
      expect(body.success).toBe(true)
      createdTenantId = Number((body.data as Tenant).id)
    })
  })

  describe('contributor access (forbidden)', () => {
    it('GET /tenants — contributor gets 403', async () => {
      const { status } = await apiGet('/tenants', contribToken)
      expect(status).toBe(403)
    })

    it('POST /tenants — contributor gets 403', async () => {
      const { status } = await apiPost('/tenants', {
        name: 'Should Fail',
        slug: 'should-fail',
      }, contribToken)
      expect(status).toBe(403)
    })
  })

  it('requires auth', async () => {
    const { status } = await apiGet('/tenants')
    expect(status).toBe(401)
  })
})
