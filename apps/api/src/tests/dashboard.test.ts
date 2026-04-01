import { describe, it, expect, beforeAll } from 'bun:test'
import { apiGet } from './helpers/client'
import { loginAsAdmin } from './helpers/auth'

describe('dashboard', () => {
  let token: string

  beforeAll(async () => {
    token = await loginAsAdmin()
  })

  it('GET /dashboard — returns summary data', async () => {
    const { status, body } = await apiGet('/dashboard', token)
    expect(status).toBe(200)
    expect(body.success).toBe(true)
    // Dashboard returns an object (not an array)
    expect(typeof body.data).toBe('object')
    expect(body.data).not.toBeNull()
  })

  it('requires auth', async () => {
    const { status } = await apiGet('/dashboard')
    expect(status).toBe(401)
  })
})
