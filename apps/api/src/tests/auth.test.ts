import { describe, it, expect, beforeAll } from 'bun:test'
import { apiPost, apiGet } from './helpers/client'
import { loginAsAdmin, loginAsContributor, TEST_TENANT_ID, TEST_ADMIN_EMAIL } from './helpers/auth'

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
