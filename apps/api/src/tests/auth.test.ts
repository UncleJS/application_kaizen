import { describe, it, expect, beforeAll } from 'bun:test'
import { apiPost, apiGet, apiRequest, asProxiedClient } from './helpers/client'
import { loginAsAdmin, loginAsContributor, TEST_TENANT_ID, TEST_ADMIN_EMAIL } from './helpers/auth'

const PROXY_SECRET = process.env.KAIZEN_PROXY_SECRET ?? ''

/** A random documentation-range address, so every run starts from clean rows. */
function testIp(): string {
  const n = () => Math.floor(Math.random() * 254) + 1
  return `198.51.${n()}.${n()}`
}

function loginFrom(ip: string, body: { email: string; password: string; tenantId: number }) {
  return apiRequest<{ token: string }>('POST', '/auth/login', body, undefined, { headers: asProxiedClient(ip) })
}

describe('auth', () => {
  describe('POST /auth/login', () => {
    it('returns 200 + token with valid credentials', async () => {
      const { status, body } = await apiPost('/auth/login', {
        email:    TEST_ADMIN_EMAIL,
        password: process.env.TEST_ADMIN_PASSWORD ?? process.env.SUPER_ADMIN_PASSWORD ?? 'replace_with_strong_password',
        tenantId: TEST_TENANT_ID,
      })
      expect(status).toBe(200)
      expect(body.success).toBe(true)
      const data = body.data as { token: string }
      expect(typeof data.token).toBe('string')
      expect(data.token.length).toBeGreaterThan(10)
    })

    it('returns 401 with wrong password', async () => {
      const { status, body } = await apiPost('/auth/login', {
        email:    TEST_ADMIN_EMAIL,
        password: 'definitely_wrong_password_123',
        tenantId: TEST_TENANT_ID,
      })
      expect(status).toBe(401)
      expect(body.success).toBe(false)
      expect(body.error?.code).toBe('INVALID_CREDENTIALS')
    })

    it('returns 401 with wrong tenantId', async () => {
      const { status, body } = await apiPost('/auth/login', {
        email:    TEST_ADMIN_EMAIL,
        password: process.env.TEST_ADMIN_PASSWORD ?? 'replace_with_strong_password',
        tenantId: 99999,
      })
      expect(status).toBe(401)
      expect(body.success).toBe(false)
    })

    it('returns 422/400 with missing fields', async () => {
      const { status } = await apiPost('/auth/login', { email: TEST_ADMIN_EMAIL })
      expect(status).toBeGreaterThanOrEqual(400)
    })

    it('returns 429 after repeated failed attempts', async () => {
      const email = `rate-limit-${Date.now()}@example.com`
      let lastStatus = 0

      for (let i = 0; i < 10; i += 1) {
        const { status } = await apiPost('/auth/login', {
          email,
          password: 'invalid-password-123',
          tenantId: TEST_TENANT_ID,
        })
        lastStatus = status
        if (status === 429) break
      }

      expect(lastStatus).toBe(429)
    })
  })

  describe('login rate limits behind the proxy', () => {
    let superToken: string
    let email: string
    const password = 'lockout-password-123'
    let otherTenantId: number

    beforeAll(async () => {
      if (PROXY_SECRET.length < 16) throw new Error('KAIZEN_PROXY_SECRET is not set in the test environment (dev.env)')
      superToken = await loginAsAdmin()
      const stamp = `${Date.now()}-${Math.floor(Math.random() * 1e6)}`
      email = `lockout-${stamp}@example.com`
      const tenant = await apiPost<{ id: number }>('/tenants', { name: 'Lockout Tenant', slug: `lockout-${stamp}` }, superToken)
      expect(tenant.status).toBe(201)
      otherTenantId = Number(tenant.body.data?.id)
      // The same email in two tenants.
      for (const tenantId of [TEST_TENANT_ID, otherTenantId]) {
        const user = await apiPost('/users', {
          email, firstName: 'Lock', lastName: 'Out', password, roleCode: 'viewer', tenantId,
        }, superToken)
        expect(user.status).toBe(201)
      }
    })

    async function lockOut(ip: string, tenantId: number): Promise<number[]> {
      const statuses: number[] = []
      for (let i = 0; i < 7; i += 1) {
        const { status } = await loginFrom(ip, { email, password: 'wrong-password-123', tenantId })
        statuses.push(status)
      }
      return statuses
    }

    it('throttles the failing IP once the email backoff starts', async () => {
      const statuses = await lockOut(testIp(), TEST_TENANT_ID)
      expect(statuses.slice(0, 5)).toEqual([401, 401, 401, 401, 401])
      expect(statuses.at(-1)).toBe(429)
    })

    it('a correct password from a clean IP still logs in during the email backoff', async () => {
      const attacker = testIp()
      const statuses = await lockOut(attacker, TEST_TENANT_ID)
      expect(statuses).toContain(429)

      // The attacker IP stays throttled, even with the right password.
      const blocked = await loginFrom(attacker, { email, password, tenantId: TEST_TENANT_ID })
      expect(blocked.status).toBe(429)

      const ok = await loginFrom(testIp(), { email, password, tenantId: TEST_TENANT_ID })
      expect(ok.status).toBe(200)
      expect(typeof ok.body.data?.token).toBe('string')

      // A success elsewhere does not lift the backoff for the failing IP.
      const still = await loginFrom(attacker, { email, password: 'wrong-password-123', tenantId: TEST_TENANT_ID })
      expect(still.status).toBe(429)
    })

    it('the email backoff does not cross tenants', async () => {
      const ip = testIp()
      const statuses = await lockOut(ip, TEST_TENANT_ID)
      expect(statuses.at(-1)).toBe(429)

      // Same IP and email, other tenant: not throttled by tenant 1's backoff.
      const wrong = await loginFrom(ip, { email, password: 'wrong-password-123', tenantId: otherTenantId })
      expect(wrong.status).toBe(401)
      const ok = await loginFrom(ip, { email, password, tenantId: otherTenantId })
      expect(ok.status).toBe(200)
    })

    it('ignores X-Forwarded-For without the proxy secret', async () => {
      const forgedEmail = `forged-${Date.now()}@example.com`
      let saw429 = false
      for (let i = 0; i < 10 && !saw429; i += 1) {
        // A new forged address on every attempt: if it were trusted, each one
        // would be a clean IP and never be throttled.
        const { status } = await apiRequest('POST', '/auth/login',
          { email: forgedEmail, password: 'wrong-password-123', tenantId: TEST_TENANT_ID },
          undefined,
          { headers: { 'X-Forwarded-For': testIp(), 'X-Kaizen-Proxy': 'not-the-secret-0000000000000000000000' } })
        saw429 = status === 429
      }
      expect(saw429).toBe(true)
    })

    it('trusts X-Forwarded-For with the proxy secret', async () => {
      const trustedEmail = `trusted-${Date.now()}@example.com`
      const statuses: number[] = []
      for (let i = 0; i < 10; i += 1) {
        const { status } = await loginFrom(testIp(), { email: trustedEmail, password: 'wrong-password-123', tenantId: TEST_TENANT_ID })
        statuses.push(status)
      }
      // Every attempt comes from a different (clean) client address.
      expect(statuses.every((s) => s === 401)).toBe(true)
    })
  })

  describe('GET /auth/me', () => {
    let token: string

    beforeAll(async () => {
      token = await loginAsAdmin()
    })

    it('returns current user with valid token', async () => {
      const { status, body } = await apiGet('/auth/me', token)
      expect(status).toBe(200)
      expect(body.success).toBe(true)
      const data = body.data as { email: string; tenantId: number }
      expect(data.email).toBe(TEST_ADMIN_EMAIL)
      expect(typeof data.tenantId).toBe('number')
    })

    it('returns 401 without token', async () => {
      const { status, body } = await apiGet('/auth/me')
      expect(status).toBe(401)
      expect(body.success).toBe(false)
    })

    it('returns 401 with malformed token', async () => {
      const { status } = await apiGet('/auth/me', 'not-a-real-token')
      expect(status).toBe(401)
    })
  })

  describe('POST /auth/logout', () => {
    it('returns 200 and revokes token', async () => {
      const token = await loginAsAdmin()
      const { status, body } = await apiPost('/auth/logout', {}, token)
      expect(status).toBe(200)
      expect(body.success).toBe(true)

      const me = await apiGet('/auth/me', token)
      expect(me.status).toBe(401)
    })
  })
})
