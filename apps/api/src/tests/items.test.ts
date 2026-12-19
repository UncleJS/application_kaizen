import { describe, it, expect, beforeAll, afterAll } from 'bun:test'
import { apiGet, apiPost, apiPatch, apiDelete, apiPatchVersioned, currentVersion } from './helpers/client'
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

describe('items — create status, transitions, history and sorting', () => {
  let token: string
  const created: number[] = []
  let statusIds: Record<string, number> = {}

  type Lkp = { id: number; code: string }
  type HistoryRow = { action: string; diff: Record<string, [unknown, unknown]> | string | null; note: string | null; changedBy: number; changedByName?: string | null }

  async function createItem(extra: Record<string, unknown> = {}) {
    const fx = await getFixtures()
    const res = await apiPost<Item>('/items', {
      title:      `Item rules ${Date.now()} ${Math.random().toString(36).slice(2, 8)}`,
      itemTypeId: fx.defaultItemTypeId,
      assignedTo: fx.assignedUserId,
      ...extra,
    }, token)
    if (res.status === 201 && res.body.data?.id) created.push(Number(res.body.data.id))
    return res
  }

  async function transition(id: number, from: string, to: string, note?: string) {
    return apiPatch<Item>(`/items/${id}/status`, {
      toStatusId:        statusIds[to],
      toStatusCode:      to,
      fromStatusCode:    from,
      expectedUpdatedAt: await currentVersion(`/items/${id}`, token),
      ...(note ? { note } : {}),
    }, token)
  }

  function parseDiff(row: HistoryRow): Record<string, [unknown, unknown]> {
    if (!row.diff) return {}
    return typeof row.diff === 'string' ? JSON.parse(row.diff) : row.diff
  }

  beforeAll(async () => {
    token = await loginAsAdmin()
    const res = await apiGet<Lkp[]>('/lookups/statuses?entityType=item', token)
    statusIds = Object.fromEntries((res.body.data ?? []).map((s) => [s.code, s.id]))
  })

  afterAll(async () => {
    for (const id of created) await apiDelete(`/items/${id}`, token)
  })

  it('POST /items without statusId starts the item as draft', async () => {
    const { status, body } = await createItem()
    expect(status).toBe(201)
    expect(body.data?.statusId).toBe(statusIds.draft)
  })

  it('POST /items with statusId draft is accepted', async () => {
    const { status, body } = await createItem({ statusId: statusIds.draft })
    expect(status).toBe(201)
    expect(body.data?.statusId).toBe(statusIds.draft)
  })

  it('POST /items with any later status is refused with 422', async () => {
    for (const code of ['closed', 'in_progress', 'verified']) {
      const { status, body } = await createItem({ statusId: statusIds[code] })
      expect(status).toBe(422)
      expect(body.error?.code).toBe('INVALID_TRANSITION')
    }
  })

  it('a rejected item can be closed, and closedAt is set', async () => {
    const { body } = await createItem()
    const id = Number(body.data?.id)

    const rejected = await transition(id, 'draft', 'rejected')
    expect(rejected.status).toBe(200)

    const closed = await transition(id, 'rejected', 'closed')
    expect(closed.status).toBe(200)
    const data = closed.body.data as Item & { closedAt?: string | null; resolvedAt?: string | null }
    expect(data.statusId).toBe(statusIds.closed)
    expect(data.closedAt).toBeTruthy()
    expect(data.resolvedAt).toBeTruthy()
  })

  it('history: a status note is stored, a resave logs no spurious due date change, reassigning logs ASSIGN', async () => {
    const fx = await getFixtures()
    const { body } = await createItem({ dueDate: '2030-01-15' })
    const id = Number(body.data?.id)

    const moved = await transition(id, 'draft', 'submitted', 'Ready for review')
    expect(moved.status).toBe(200)

    // Same due date and title again, as the edit form sends them.
    const resave = await apiPatchVersioned(`/items/${id}`, { title: 'History check item', dueDate: '2030-01-15' }, token)
    expect(resave.status).toBe(200)

    const users = await apiGet<Array<{ id: number }>>('/lookups/users', token)
    const other = (users.body.data ?? []).find((u) => u.id !== fx.assignedUserId)

    if (other) {
      const reassigned = await apiPatchVersioned(`/items/${id}`, { assignedTo: other.id }, token)
      expect(reassigned.status).toBe(200)
    }

    const history = await apiGet<HistoryRow[]>(`/items/${id}/history`, token)
    expect(history.status).toBe(200)
    const rows = history.body.data ?? []

    const statusRow = rows.find((r) => r.action === 'STATUS_CHANGE')
    expect(statusRow?.note).toBe('Ready for review')
    expect(parseDiff(statusRow!).status).toEqual(['draft', 'submitted'])

    for (const row of rows) {
      expect(parseDiff(row).dueDate).toBeUndefined()
    }
    const titleRow = rows.find((r) => parseDiff(r).title)
    expect(titleRow?.action).toBe('UPDATE')

    if (other) {
      const assignRow = rows.find((r) => r.action === 'ASSIGN')
      expect(assignRow).toBeDefined()
      expect(parseDiff(assignRow!).assignedTo).toEqual([fx.assignedUserId, other.id])
    }

    // The actor's name comes with every row.
    expect(typeof rows[0]?.changedByName).toBe('string')
  })

  it('GET /items sorts server-side across the whole result set', async () => {
    const stamp = `sortcheck${Date.now()}`
    await createItem({ title: `${stamp} b` })
    await createItem({ title: `${stamp} a` })
    await createItem({ title: `${stamp} c` })

    const asc = await apiGet<Item[]>(`/items?search=${stamp}&sort=title&order=asc&pageSize=2`, token)
    expect(asc.status).toBe(200)
    expect((asc.body.data ?? []).map((r) => r.title)).toEqual([`${stamp} a`, `${stamp} b`])
    expect(asc.body.pagination?.total).toBe(3)

    const descPage2 = await apiGet<Item[]>(`/items?search=${stamp}&sort=title&order=desc&pageSize=2&page=2`, token)
    expect(descPage2.status).toBe(200)
    expect((descPage2.body.data ?? []).map((r) => r.title)).toEqual([`${stamp} a`])

    for (const key of ['ref', 'itemType', 'status', 'priority', 'dueDate', 'assigned', 'created']) {
      const res = await apiGet(`/items?sort=${key}&order=desc`, token)
      expect(res.status).toBe(200)
    }
  })

  it('GET /items refuses an unknown sort column', async () => {
    const { status } = await apiGet('/items?sort=password', token)
    expect(status).toBe(422)
  })
})
