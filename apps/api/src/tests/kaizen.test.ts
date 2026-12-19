import { describe, it, expect, beforeAll, afterAll } from 'bun:test'
import { apiGet, apiPost, apiPatch, apiDelete, apiPatchVersioned } from './helpers/client'
import { loginAsAdmin } from './helpers/auth'
import { expectSortKeys, expectOrdered } from './helpers/sort'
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

  it('POST /kaizen-events — defaults to Planned when statusId is omitted', async () => {
    const fx = await getFixtures()
    const { status, body } = await apiPost<KaizenEvent>('/kaizen-events', {
      title:      'Kaizen default status',
      assignedTo: fx.assignedUserId,
    }, token)
    expect(status).toBe(201)
    expect(body.data?.statusId).toBe(fx.kaizenStatusId)
    await apiDelete(`/kaizen-events/${body.data?.id}`, token)
  })

  it('POST /kaizen-events — 422 when the end date is before the start date', async () => {
    const fx = await getFixtures()
    const { status, body } = await apiPost('/kaizen-events', {
      title:      'Kaizen backwards dates',
      assignedTo: fx.assignedUserId,
      startDate:  '2026-05-10',
      endDate:    '2026-05-09',
    }, token)
    expect(status).toBe(422)
    expect(body.error?.code).toBe('INVALID_DATE_RANGE')
  })

  it('POST + PATCH /kaizen-events — same-day events save; PATCH rejects an end before the start', async () => {
    const fx = await getFixtures()
    const created = await apiPost<KaizenEvent>('/kaizen-events', {
      title:      'Kaizen one-day event',
      assignedTo: fx.assignedUserId,
      startDate:  '2026-05-10',
      endDate:    '2026-05-10',
    }, token)
    expect(created.status).toBe(201)
    const id = Number(created.body.data?.id)

    // Only the end date is sent: it is checked against the stored start date.
    const endOnly = await apiPatchVersioned(`/kaizen-events/${id}`, { endDate: '2026-05-01' }, token)
    expect(endOnly.status).toBe(422)
    expect(endOnly.body.error?.code).toBe('INVALID_DATE_RANGE')

    // Only the start date is sent: it is checked against the stored end date.
    const startOnly = await apiPatchVersioned(`/kaizen-events/${id}`, { startDate: '2026-06-01' }, token)
    expect(startOnly.status).toBe(422)
    expect(startOnly.body.error?.code).toBe('INVALID_DATE_RANGE')

    // Moving both together is fine.
    const both = await apiPatchVersioned(`/kaizen-events/${id}`, { startDate: '2026-06-01', endDate: '2026-06-05' }, token)
    expect(both.status).toBe(200)

    // Clearing the end date removes the constraint.
    const cleared = await apiPatchVersioned(`/kaizen-events/${id}`, { endDate: null }, token)
    expect(cleared.status).toBe(200)

    await apiDelete(`/kaizen-events/${id}`, token)
  })

  it('requires auth', async () => {
    const { status } = await apiGet('/kaizen-events')
    expect(status).toBe(401)
  })
})

describe('kaizen events — server-side sorting', () => {
  let token: string

  beforeAll(async () => {
    token = await loginAsAdmin()
  })

  it('GET /kaizen-events accepts every sort key and refuses an unknown one', async () => {
    await expectSortKeys('/kaizen-events', ['title', 'status', 'facilitator', 'start', 'end'], token)
  })

  it('GET /kaizen-events orders by start across the result set', async () => {
    await expectOrdered('/kaizen-events', 'start', 'startDate', token)
  })
})
