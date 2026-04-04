import { beforeAll, describe, expect, it } from 'bun:test'
import { apiGet, apiPost } from './helpers/client'
import { loginAsAdmin } from './helpers/auth'

type LookupRow = { id: number; code: string }

describe('security hardening', () => {
  let token: string
  let itemTypeId = 0
  let itemStatusId = 0

  beforeAll(async () => {
    token = await loginAsAdmin()

    const [itemTypesRes, statusesRes] = await Promise.all([
      apiGet<LookupRow[]>('/lookups/item-types', token),
      apiGet<LookupRow[]>('/lookups/statuses?entityType=item', token),
    ])

    expect(itemTypesRes.status).toBe(200)
    expect(statusesRes.status).toBe(200)

    itemTypeId = Number(itemTypesRes.body.data?.[0]?.id ?? 0)
    itemStatusId = Number(statusesRes.body.data?.[0]?.id ?? 0)

    expect(itemTypeId).toBeGreaterThan(0)
    expect(itemStatusId).toBeGreaterThan(0)
  })

  it('POST /items rejects assignee that is not in tenant', async () => {
    const { status, body } = await apiPost('/items', {
      title: 'Security: invalid assignee must fail',
      itemTypeId,
      statusId: itemStatusId,
      assignedTo: 99999999,
    }, token)

    expect(status).toBe(422)
    expect(body.success).toBe(false)
    expect(body.error?.code).toBe('INVALID_ASSIGNEE')
  })

  it('GET /items search handles wildcard payload safely', async () => {
    const { status, body } = await apiGet('/items?search=%25_%5C', token)
    expect(status).toBe(200)
    expect(body.success).toBe(true)
  })
})
