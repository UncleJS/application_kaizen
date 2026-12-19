import { describe, it, expect, beforeAll, afterAll } from 'bun:test'
import { apiGet, apiPost, apiPatch, apiDelete, apiPatchVersioned, currentVersion } from './helpers/client'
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

describe('actions — create status, overdue, item filter and sorting', () => {
  let token: string
  let itemId: number
  let statusIds: Record<string, number> = {}
  const createdActions: number[] = []
  const createdItems: number[] = []

  type Lkp = { id: number; code: string }
  type ActionRow = Action & { statusCode?: string; statusLabel?: string; assignedName?: string | null }

  async function createAction(extra: Record<string, unknown> = {}) {
    const fx = await getFixtures()
    const res = await apiPost<Action>('/actions', {
      itemId,
      title:      `Action rules ${Date.now()} ${Math.random().toString(36).slice(2, 8)}`,
      assignedTo: fx.assignedUserId,
      ...extra,
    }, token)
    if (res.status === 201 && res.body.data?.id) createdActions.push(Number(res.body.data.id))
    return res
  }

  async function transition(id: number, from: string, to: string) {
    return apiPatch<Action>(`/actions/${id}/status`, {
      toStatusId:        statusIds[to],
      toStatusCode:      to,
      fromStatusCode:    from,
      expectedUpdatedAt: await currentVersion(`/actions/${id}`, token),
    }, token)
  }

  beforeAll(async () => {
    token = await loginAsAdmin()
    const fx = await getFixtures()
    const statuses = await apiGet<Lkp[]>('/lookups/statuses?entityType=action', token)
    statusIds = Object.fromEntries((statuses.body.data ?? []).map((s) => [s.code, s.id]))

    const item = await apiPost<Item>('/items', {
      title:      `Seed item for action rules ${Date.now()}`,
      itemTypeId: fx.defaultItemTypeId,
      assignedTo: fx.assignedUserId,
    }, token)
    expect(item.status).toBe(201)
    itemId = Number(item.body.data?.id)
    createdItems.push(itemId)
  })

  afterAll(async () => {
    for (const id of createdActions) await apiDelete(`/actions/${id}`, token)
    for (const id of createdItems) await apiDelete(`/items/${id}`, token)
  })

  it('POST /actions without statusId starts the action as not_started', async () => {
    const { status, body } = await createAction()
    expect(status).toBe(201)
    expect((body.data as Action).statusId).toBe(statusIds.not_started)
    expect((body.data as Action).completedAt ?? null).toBeNull()
  })

  it('POST /actions with any later status is refused with 422', async () => {
    for (const code of ['complete', 'cancelled', 'in_progress']) {
      const { status, body } = await createAction({ statusId: statusIds[code] })
      expect(status).toBe(422)
      expect(body.error?.code).toBe('INVALID_TRANSITION')
    }
  })

  it('a cancelled or complete past-due action is not overdue; an open one is', async () => {
    const open = await createAction({ dueDate: '2001-01-02' })
    const cancelled = await createAction({ dueDate: '2001-01-02' })
    const complete = await createAction({ dueDate: '2001-01-02' })
    const openId = Number(open.body.data?.id)
    const cancelledId = Number(cancelled.body.data?.id)
    const completeId = Number(complete.body.data?.id)

    expect((await transition(cancelledId, 'not_started', 'cancelled')).status).toBe(200)
    expect((await transition(completeId, 'not_started', 'in_progress')).status).toBe(200)
    expect((await transition(completeId, 'in_progress', 'complete')).status).toBe(200)

    const { status, body } = await apiGet<ActionRow[]>(`/actions?itemId=${itemId}&overdue=true&pageSize=100`, token)
    expect(status).toBe(200)
    const ids = (body.data ?? []).map((a) => Number(a.id))
    expect(ids).toContain(openId)
    expect(ids).not.toContain(cancelledId)
    expect(ids).not.toContain(completeId)
  })

  it('GET /actions?itemId= returns only that item\'s actions, with labels and the assignee name', async () => {
    await createAction()
    const { status, body } = await apiGet<ActionRow[]>(`/actions?itemId=${itemId}&pageSize=100`, token)
    expect(status).toBe(200)
    const rows = body.data ?? []
    expect(rows.length).toBeGreaterThan(0)
    for (const row of rows) {
      expect(Number(row.itemId)).toBe(itemId)
      expect(typeof row.statusLabel).toBe('string')
      expect(typeof row.assignedName).toBe('string')
    }
  })

  it('GET /actions sorts server-side and refuses an unknown sort column', async () => {
    const stamp = `actsort${Date.now()}`
    await createAction({ title: `${stamp} b` })
    await createAction({ title: `${stamp} a` })
    await createAction({ title: `${stamp} c` })

    const asc = await apiGet<ActionRow[]>(`/actions?search=${stamp}&sort=title&order=asc&pageSize=2`, token)
    expect(asc.status).toBe(200)
    expect((asc.body.data ?? []).map((a) => a.title)).toEqual([`${stamp} a`, `${stamp} b`])

    const desc = await apiGet<ActionRow[]>(`/actions?search=${stamp}&sort=title&order=desc`, token)
    expect((desc.body.data ?? []).map((a) => a.title)).toEqual([`${stamp} c`, `${stamp} b`, `${stamp} a`])

    for (const key of ['status', 'priority', 'dueDate', 'assigned', 'created']) {
      expect((await apiGet(`/actions?sort=${key}&order=asc`, token)).status).toBe(200)
    }
    expect((await apiGet('/actions?sort=password', token)).status).toBe(422)
  })
})
