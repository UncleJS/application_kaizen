import { describe, it, expect, beforeAll, afterAll } from 'bun:test'
import { apiGet, apiPost, apiPatch, apiDelete, apiPatchVersioned } from './helpers/client'
import { loginAsAdmin } from './helpers/auth'
import { getFixtures } from './helpers/fixtures'

type KaizenEvent = { id: number; title: string; [k: string]: unknown }

describe('kaizen', () => {
  let token: string
  let kaizenId: number | null = null
  let linkedItemId: number | null = null

  beforeAll(async () => {
    token = await loginAsAdmin()
  })

  afterAll(async () => {
    if (linkedItemId && kaizenId) {
      await apiDelete(`/kaizen-events/${kaizenId}/items/${linkedItemId}`, token)
    }
    if (linkedItemId) await apiDelete(`/items/${linkedItemId}`, token)
    if (kaizenId) await apiDelete(`/kaizen-events/${kaizenId}`, token)
  })

  it('GET /kaizen-events — returns list', async () => {
    const { status, body } = await apiGet('/kaizen-events', token)
    expect(status).toBe(200)
    expect(Array.isArray(body.data)).toBe(true)
  })

  it('POST /kaizen-events — creates kaizen event', async () => {
    const fx = await getFixtures()
    const { status, body } = await apiPost('/kaizen-events', {
      title:       'Test kaizen event',
      description: 'Continuous improvement test',
      statusId:    fx.kaizenStatusId,
      assignedTo:  fx.assignedUserId,
    }, token)
    expect(status).toBe(201)
    expect(body.success).toBe(true)
    kaizenId = Number((body.data as KaizenEvent).id)
    expect(kaizenId).toBeGreaterThan(0)
  })

  it('GET /kaizen-events/:id — returns kaizen event', async () => {
    const { status, body } = await apiGet(`/kaizen-events/${kaizenId}`, token)
    expect(status).toBe(200)
    expect((body.data as KaizenEvent).id).toBe(kaizenId!)
  })

  it('PATCH /kaizen-events/:id — updates kaizen event', async () => {
    const { status, body } = await apiPatchVersioned(`/kaizen-events/${kaizenId}`, {
      title: 'Updated kaizen event',
    }, token)
    expect(status).toBe(200)
    expect((body.data as KaizenEvent).title).toBe('Updated kaizen event')
  })

  it('POST /kaizen-events/:id/items — links an item', async () => {
    const fx = await getFixtures()
    // Create a throwaway item to link
    const { body: itemBody } = await apiPost('/items', {
      title:      'Item for kaizen link',
      itemTypeId: fx.defaultItemTypeId,
      statusId:   fx.openStatusId,
      assignedTo: fx.assignedUserId,
      priorityId: fx.mediumPriorityId,
    }, token)
    linkedItemId = Number((itemBody.data as { id: number }).id)

    const { status, body } = await apiPost(`/kaizen-events/${kaizenId}/items`, {
      itemIds: [linkedItemId],
    }, token)
    expect([200, 201]).toContain(status)
    expect(body.success).toBe(true)
  })

  it('DELETE /kaizen-events/:id/items/:itemId — unlinks the item', async () => {
    const { status } = await apiDelete(`/kaizen-events/${kaizenId}/items/${linkedItemId}`, token)
    expect(status).toBe(200)
  })

  it('DELETE /kaizen-events/:id — archives kaizen event', async () => {
    const { status } = await apiDelete(`/kaizen-events/${kaizenId}`, token)
    expect(status).toBe(200)
  })

  it('requires auth', async () => {
    const { status } = await apiGet('/kaizen-events')
    expect(status).toBe(401)
  })
})
