import { describe, it, expect, beforeAll, afterAll } from 'bun:test'
import { apiGet, apiPost, apiPatch, apiDelete } from './helpers/client'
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
      // Test tenant must be present. Other test runs add tenants, so it can be
      // past page 1: walk every page instead of assuming it is on the first.
      let found = false
      for (let page = 1; page <= 50 && !found; page++) {
        const res = await apiGet(`/tenants?page=${page}&pageSize=100`, adminToken)
        const list = res.body.data as Tenant[]
        found = list.some(t => t.id === TEST_TENANT_ID)
        if (list.length < 100) break
      }
      expect(found).toBe(true)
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

    it('PATCH /tenants/:id — rejects an archived tenant', async () => {
      expect(createdTenantId).toBeGreaterThan(0)
      const archived = await apiDelete(`/tenants/${createdTenantId}`, adminToken)
      expect(archived.status).toBe(200)
      const { status, body } = await apiPatch(`/tenants/${createdTenantId}`, {
        name: 'Renamed after archive',
      }, adminToken)
      expect(status).toBe(409)
      expect(body.success).toBe(false)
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
