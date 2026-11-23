import { describe, it, expect, beforeAll, afterAll } from 'bun:test'
import { apiGet, apiPost, apiPatch, apiDelete, apiPatchVersioned } from './helpers/client'
import { loginAsAdmin } from './helpers/auth'
import { getFixtures } from './helpers/fixtures'

type Action = { id: number; title: string; [k: string]: unknown }
type Item = { id: number }

describe('actions', () => {
  let token: string
  let actionId: number | null = null
  let seedItemId: number | null = null

  beforeAll(async () => {
    token = await loginAsAdmin()
  })

  afterAll(async () => {
    if (actionId) await apiDelete(`/actions/${actionId}`, token)
    if (seedItemId) await apiDelete(`/items/${seedItemId}`, token)
  })

  it('GET /actions — returns list', async () => {
    const { status, body } = await apiGet('/actions', token)
    expect(status).toBe(200)
    expect(body.success).toBe(true)
    expect(Array.isArray(body.data)).toBe(true)
  })

  it('POST /actions — creates action', async () => {
    const fx = await getFixtures()

    const itemRes = await apiPost<Item>('/items', {
      title: `Seed item for action ${Date.now()}`,
      itemTypeId: fx.defaultItemTypeId,
      statusId: fx.openStatusId,
      assignedTo: fx.assignedUserId,
    }, token)
    expect(itemRes.status).toBe(201)
    const itemId = Number(itemRes.body.data?.id)
    expect(itemId).toBeGreaterThan(0)
    seedItemId = itemId

    const { status, body } = await apiPost('/actions', {
      itemId,
      title:      'Test action',
      statusId:   fx.actionStatusId,
      assignedTo: fx.assignedUserId,
      priorityId: fx.mediumPriorityId,
      dueDate:    new Date(Date.now() + 7 * 86400_000).toISOString().slice(0, 10),
    }, token)
    expect(status).toBe(201)
    expect(body.success).toBe(true)
    const data = body.data as Action
    expect(data.id).toBeGreaterThan(0)
    actionId = Number(data.id)
  })

  it('GET /actions/:id — returns action', async () => {
    const { status, body } = await apiGet(`/actions/${actionId}`, token)
    expect(status).toBe(200)
    expect((body.data as Action).id).toBe(actionId!)
  })

  it('PATCH /actions/:id — updates action', async () => {
    const { status, body } = await apiPatchVersioned(`/actions/${actionId}`, {
      title: 'Updated test action',
    }, token)
    expect(status).toBe(200)
    expect((body.data as Action).title).toBe('Updated test action')
  })

  it('DELETE /actions/:id — archives action', async () => {
    const { status } = await apiDelete(`/actions/${actionId}`, token)
    expect(status).toBe(200)
  })

  it('requires auth', async () => {
    const { status } = await apiGet('/actions')
    expect(status).toBe(401)
  })
})
