import { afterAll, beforeAll, describe, expect, it } from 'bun:test'
import { apiDelete, apiGet, apiPatch, apiPost, apiPatchVersioned } from './helpers/client'
import { loginAsAdmin } from './helpers/auth'

describe('benefits', () => {
  let token: string
  let itemId: number | null = null
  let benefitId: number | null = null

  beforeAll(async () => {
    token = await loginAsAdmin()
  })

  afterAll(async () => {
    if (benefitId) await apiDelete(`/benefits/${benefitId}`, token)
    if (itemId) await apiDelete(`/items/${itemId}`, token)
  })

  it('creates and updates a benefit', async () => {
    const [usersRes, itemTypesRes, itemStatusesRes, benefitTypesRes] = await Promise.all([
      apiGet('/lookups/users', token),
      apiGet('/lookups/item-types', token),
      apiGet('/lookups/statuses?entityType=item', token),
      apiGet('/lookups/benefit-types', token),
    ])

    const assigneeId = Number((usersRes.body.data as Array<{ id: number }>)?.[0]?.id ?? 0)
    const itemTypeId = Number((itemTypesRes.body.data as Array<{ id: number }>)?.[0]?.id ?? 0)
    const itemStatusId = Number((itemStatusesRes.body.data as Array<{ id: number }>)?.[0]?.id ?? 0)
    const benefitTypeId = Number((benefitTypesRes.body.data as Array<{ id: number }>)?.[0]?.id ?? 0)

    expect(assigneeId).toBeGreaterThan(0)
    expect(itemTypeId).toBeGreaterThan(0)
    expect(itemStatusId).toBeGreaterThan(0)
    expect(benefitTypeId).toBeGreaterThan(0)

    const itemRes = await apiPost('/items', {
      title: `Benefit seed item ${Date.now()}`,
      itemTypeId,
      statusId: itemStatusId,
      assignedTo: assigneeId,
    }, token)
    expect(itemRes.status).toBe(201)
    itemId = Number((itemRes.body.data as { id: number })?.id)

    const createRes = await apiPost('/benefits', {
      itemId,
      benefitTypeId,
      assignedTo: assigneeId,
      description: 'Initial benefit hypothesis',
    }, token)
    expect(createRes.status).toBe(201)
    benefitId = Number((createRes.body.data as { id: number })?.id)
    expect(benefitId).toBeGreaterThan(0)

    const updateRes = await apiPatchVersioned(`/benefits/${benefitId}`, {
      actualValue: '12',
      unit: 'hours/week',
    }, token)
    expect(updateRes.status).toBe(200)
    expect(updateRes.body.success).toBe(true)
  })
})
