import { describe, it, expect, beforeAll } from 'bun:test'
import { apiGet, apiPost, apiPut, apiDelete } from './helpers/client'
import { loginAsAdmin } from './helpers/auth'
import { getFixtures } from './helpers/fixtures'

type KaizenEvent = { id: number; title: string; [k: string]: unknown }

describe('kaizen', () => {
  let token: string
  let kaizenId: number
  let linkedItemId: number

  beforeAll(async () => {
    token = await loginAsAdmin()
  })

  it('GET /kaizen — returns list', async () => {
    const { status, body } = await apiGet('/kaizen', token)
    expect(status).toBe(200)
    expect(Array.isArray(body.data)).toBe(true)
  })

  it('POST /kaizen — creates kaizen event', async () => {
    const fx = await getFixtures()
    const { status, body } = await apiPost('/kaizen', {
      title:       'Test kaizen event',
      description: 'Continuous improvement test',
    }, token)
    expect(status).toBe(201)
    expect(body.success).toBe(true)
    kaizenId = (body.data as KaizenEvent).id
    expect(kaizenId).toBeGreaterThan(0)
  })

  it('GET /kaizen/:id — returns kaizen event', async () => {
    const { status, body } = await apiGet(`/kaizen/${kaizenId}`, token)
    expect(status).toBe(200)
    expect((body.data as KaizenEvent).id).toBe(kaizenId)
  })

  it('PUT /kaizen/:id — updates kaizen event', async () => {
    const { status, body } = await apiPut(`/kaizen/${kaizenId}`, {
      title: 'Updated kaizen event',
    }, token)
    expect(status).toBe(200)
    expect((body.data as KaizenEvent).title).toBe('Updated kaizen event')
  })

  it('POST /kaizen/:id/items — links an item', async () => {
    const fx = await getFixtures()
    // Create a throwaway item to link
    const { body: itemBody } = await apiPost('/items', {
      title:      'Item for kaizen link',
      itemTypeId: fx.defaultItemTypeId,
      priorityId: fx.mediumPriorityId,
    }, token)
    linkedItemId = (itemBody.data as { id: number }).id

    const { status, body } = await apiPost(`/kaizen/${kaizenId}/items`, {
      itemId: linkedItemId,
    }, token)
    expect([200, 201]).toContain(status)
    expect(body.success).toBe(true)
  })

  it('DELETE /kaizen/:id/items/:itemId — unlinks the item', async () => {
    const { status } = await apiDelete(`/kaizen/${kaizenId}/items/${linkedItemId}`, token)
    expect([200, 204]).toContain(status)
  })

  it('DELETE /kaizen/:id — archives kaizen event', async () => {
    const { status } = await apiDelete(`/kaizen/${kaizenId}`, token)
    expect(status).toBe(200)
  })

  it('requires auth', async () => {
    const { status } = await apiGet('/kaizen')
    expect(status).toBe(401)
  })
})
