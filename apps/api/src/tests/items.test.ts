import { describe, it, expect, beforeAll, afterAll } from 'bun:test'
import { apiGet, apiPost, apiPatch, apiDelete, apiPatchVersioned } from './helpers/client'
import { loginAsAdmin } from './helpers/auth'
import { getFixtures } from './helpers/fixtures'

type Item = { id: number; title: string; statusId: number; [k: string]: unknown }

describe('items', () => {
  let token: string
  let itemId: number | null = null

  beforeAll(async () => {
    token = await loginAsAdmin()
  })

  afterAll(async () => {
    if (itemId) await apiDelete(`/items/${itemId}`, token)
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
      statusId:   fx.openStatusId,
      assignedTo: fx.assignedUserId,
      priorityId: fx.mediumPriorityId,
    }, token)
    expect(status).toBe(201)
    expect(body.success).toBe(true)
    const data = body.data as Item
    expect(data.id).toBeGreaterThan(0)
    expect(data.title).toBe('Test item from bun:test')
    itemId = Number(data.id)
  })

  it('GET /items/:id — returns the created item', async () => {
    const { status, body } = await apiGet(`/items/${itemId}`, token)
    expect(status).toBe(200)
    expect(body.success).toBe(true)
    const data = body.data as Item
    expect(data.id).toBe(itemId!)
  })

  it('PATCH /items/:id — updates the item', async () => {
    const { status, body } = await apiPatchVersioned(`/items/${itemId}`, {
      title: 'Updated test item',
    }, token)
    expect(status).toBe(200)
    expect(body.success).toBe(true)
    const data = body.data as Item
    expect(data.title).toBe('Updated test item')
  })

  it('PATCH /items/:id/status — one transition wins and a stale one returns 409', async () => {
    const fx = await getFixtures()
    const payload = {
      toStatusId: fx.submittedStatusId,
      fromStatusCode: 'draft',
      toStatusCode: 'submitted',
      note: 'Transition from test',
    }
    const [a, b] = await Promise.all([
      apiPatch(`/items/${itemId}/status`, payload, token),
      apiPatch(`/items/${itemId}/status`, payload, token),
    ])
    const statuses = [a.status, b.status].sort((x, y) => x - y)
    expect(statuses).toEqual([200, 409])
    expect([a.body.success, b.body.success].filter(Boolean)).toHaveLength(1)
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

  it('GET /items/:id — archived item still readable with archivedAt set', async () => {
    const { status, body } = await apiGet(`/items/${itemId}`, token)
    expect(status).toBe(200)
    expect((body.data as { archivedAt?: unknown }).archivedAt).toBeDefined()
  })

  it('GET /items — requires auth', async () => {
    const { status } = await apiGet('/items')
    expect(status).toBe(401)
  })
})
