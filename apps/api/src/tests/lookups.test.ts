import { beforeAll, describe, expect, it } from 'bun:test'
import { apiGet } from './helpers/client'
import { loginAsAdmin } from './helpers/auth'

describe('lookups', () => {
  let token: string

  beforeAll(async () => {
    token = await loginAsAdmin()
  })

  it('GET /lookups foundational endpoints return arrays', async () => {
    const [itemTypes, statuses, priorities, users, sPillars] = await Promise.all([
      apiGet('/lookups/item-types', token),
      apiGet('/lookups/statuses?entityType=item', token),
      apiGet('/lookups/priorities', token),
      apiGet('/lookups/users', token),
      apiGet('/lookups/s-pillars', token),
    ])

    for (const res of [itemTypes, statuses, priorities, users, sPillars]) {
      expect(res.status).toBe(200)
      expect(res.body.success).toBe(true)
      expect(Array.isArray(res.body.data)).toBe(true)
    }

    for (const res of [itemTypes, statuses, priorities, users]) {
      expect((res.body.data as unknown[]).length).toBeGreaterThan(0)
    }
  })
})
