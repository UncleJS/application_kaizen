import { describe, it, expect, beforeAll } from 'bun:test'
import { apiGet, apiPost, apiPut, apiDelete } from './helpers/client'
import { loginAsAdmin } from './helpers/auth'
import { getFixtures } from './helpers/fixtures'

type Item = { id: number; title: string; statusId: number; [k: string]: unknown }

describe('items', () => {
  let token: string
  let itemId: number

  beforeAll(async () => {
    token = await loginAsAdmin()
  })

  it('GET /items — returns paginated list', async () => {
    const { status, body } = await apiGet('/items', token)
    expect(status).toBe(200)
    expect(body.success).toBe(true)
    expect(Array.isArray(body.data)).toBe(true)
    expect(body.pagination).toBeDefined()
  })

  it('POST /items — creates a new item', async () => {
    const fx = await getFixtures()
    const { status, body } = await apiPost('/items', {
      title:      'Test item from bun:test',
      itemTypeId: fx.defaultItemTypeId,
      priorityId: fx.mediumPriorityId,
    }, token)
    expect(status).toBe(201)
    expect(body.success).toBe(true)
    const data = body.data as Item
    expect(data.id).toBeGreaterThan(0)
    expect(data.title).toBe('Test item from bun:test')
    itemId = data.id
  })

  it('GET /items/:id — returns the created item', async () => {
    const { status, body } = await apiGet(`/items/${itemId}`, token)
    expect(status).toBe(200)
    expect(body.success).toBe(true)
    const data = body.data as Item
    expect(data.id).toBe(itemId)
  })

  it('PUT /items/:id — updates the item', async () => {
    const { status, body } = await apiPut(`/items/${itemId}`, {
      title: 'Updated test item',
    }, token)
    expect(status).toBe(200)
    expect(body.success).toBe(true)
    const data = body.data as Item
    expect(data.title).toBe('Updated test item')
  })

  it('POST /items/:id/transition — advances status', async () => {
    const { status, body } = await apiPost(`/items/${itemId}/transition`, {
      statusId: (await getFixtures()).closedStatusId,
    }, token)
    // 200 on valid transition, 422 if transition not allowed from current state
    expect([200, 422]).toContain(status)
    if (status === 200) {
      expect(body.success).toBe(true)
    }
  })

  it('GET /items/:id/history — returns audit history', async () => {
    const { status, body } = await apiGet(`/items/${itemId}/history`, token)
    expect(status).toBe(200)
    expect(body.success).toBe(true)
    expect(Array.isArray(body.data)).toBe(true)
  })

  it('DELETE /items/:id — archives the item', async () => {
    const { status, body } = await apiDelete(`/items/${itemId}`, token)
    expect(status).toBe(200)
    expect(body.success).toBe(true)
  })

  it('GET /items/:id — archived item returns 404', async () => {
    const { status } = await apiGet(`/items/${itemId}`, token)
    expect(status).toBe(404)
  })

  it('GET /items — requires auth', async () => {
    const { status } = await apiGet('/items')
    expect(status).toBe(401)
  })
})
