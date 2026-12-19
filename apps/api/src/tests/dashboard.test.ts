import { describe, it, expect, beforeAll, afterAll } from 'bun:test'
import { apiGet, apiPost, apiPatch, apiDelete, currentVersion } from './helpers/client'
import { loginAsAdmin } from './helpers/auth'
import { getFixtures } from './helpers/fixtures'

type BenefitRow = {
  benefitType: string
  unit: string
  benefits: number
  withActual: number
  verified: number
  compared: number
  target: number
  actual: number
}

describe('dashboard', () => {
  let token: string

  beforeAll(async () => {
    token = await loginAsAdmin()
  })

  it('GET /dashboard/overview — returns summary data', async () => {
    const { status, body } = await apiGet('/dashboard/overview', token)
    expect(status).toBe(200)
    expect(body.success).toBe(true)
    // Dashboard returns an object (not an array)
    expect(typeof body.data).toBe('object')
    expect(body.data).not.toBeNull()
  })

  it('GET /dashboard/stats — benefit realisation is grouped by type and unit', async () => {
    const fx = await getFixtures()
    const stamp = Date.now()
    const unitA = `qa-h-${stamp}`
    const unitB = `qa-eur-${stamp}`
    const item = await apiPost<{ id: number }>('/items', {
      title: `Benefit stats item ${stamp}`,
      itemTypeId: fx.defaultItemTypeId,
      statusId:   fx.openStatusId,
      assignedTo: fx.assignedUserId,
      priorityId: fx.mediumPriorityId,
    }, token)
    expect(item.status).toBe(201)
    const itemId = Number(item.body.data!.id)
    const created: number[] = []
    const add = async (body: Record<string, unknown>) => {
      const res = await apiPost<{ id: number }>('/benefits', {
        itemId, benefitTypeId: fx.defaultBenefitTypeId, assignedTo: fx.assignedUserId, ...body,
      }, token)
      expect(res.status).toBe(201)
      created.push(Number(res.body.data!.id))
    }
    try {
      await add({ unit: unitA, targetValue: '10',  actualValue: '8' })
      await add({ unit: unitA, targetValue: '5.5', actualValue: '6' })
      await add({ unit: unitA, targetValue: '100' })              // no actual: not compared
      await add({ unit: unitB, targetValue: '1000', actualValue: '250' })

      const { status, body } = await apiGet<{ benefitRealised: BenefitRow[] }>('/dashboard/stats?days=7', token)
      expect(status).toBe(200)
      const rows = body.data!.benefitRealised
      const a = rows.find(r => r.unit === unitA)
      const b = rows.find(r => r.unit === unitB)
      expect(a).toBeDefined()
      expect(b).toBeDefined()
      expect(a!.benefits).toBe(3)
      expect(a!.withActual).toBe(2)
      expect(a!.verified).toBe(0)
      expect(a!.compared).toBe(2)
      expect(a!.target).toBeCloseTo(15.5)
      expect(a!.actual).toBeCloseTo(14)
      // Units never mix: euros stay in their own row.
      expect(b!.benefits).toBe(1)
      expect(b!.target).toBeCloseTo(1000)
      expect(b!.actual).toBeCloseTo(250)
    } finally {
      for (const id of created) await apiDelete(`/benefits/${id}`, token)
      await apiDelete(`/items/${itemId}`, token)
    }
  })

  it('requires auth', async () => {
    const { status } = await apiGet('/dashboard/overview')
    expect(status).toBe(401)
  })
})

describe('dashboard — overdue actions', () => {
  let token: string
  let itemId = 0
  const actionIds: number[] = []

  type Overview = { overdueActions: Array<{ id: number }>; overdueActionCount: number }

  beforeAll(async () => {
    token = await loginAsAdmin()
    const fx = await getFixtures()
    const item = await apiPost<{ id: number }>('/items', {
      title:      `Dashboard overdue seed ${Date.now()}`,
      itemTypeId: fx.defaultItemTypeId,
      assignedTo: fx.assignedUserId,
    }, token)
    expect(item.status).toBe(201)
    itemId = Number(item.body.data?.id)
  })

  afterAll(async () => {
    for (const id of actionIds) await apiDelete(`/actions/${id}`, token)
    if (itemId) await apiDelete(`/items/${itemId}`, token)
  })

  it('a cancelled past-due action is not listed or counted as overdue', async () => {
    const fx = await getFixtures()
    const statuses = await apiGet<Array<{ id: number; code: string }>>('/lookups/statuses?entityType=action', token)
    const cancelledId = (statuses.body.data ?? []).find((s) => s.code === 'cancelled')?.id
    expect(cancelledId).toBeDefined()

    // A very old due date sorts these first in the (due date ascending) list.
    const make = async (title: string) => {
      const res = await apiPost<{ id: number }>('/actions', {
        itemId,
        title,
        assignedTo: fx.assignedUserId,
        dueDate:    '1990-01-02',
      }, token)
      expect(res.status).toBe(201)
      const id = Number(res.body.data?.id)
      actionIds.push(id)
      return id
    }
    const openId = await make(`Overdue open ${Date.now()}`)
    const cancelledActionId = await make(`Overdue cancelled ${Date.now()}`)

    const before = await apiGet<Overview>('/dashboard/overview', token)
    const countBefore = Number(before.body.data?.overdueActionCount)

    const cancel = await apiPatch(`/actions/${cancelledActionId}/status`, {
      toStatusId:        cancelledId,
      toStatusCode:      'cancelled',
      fromStatusCode:    'not_started',
      expectedUpdatedAt: await currentVersion(`/actions/${cancelledActionId}`, token),
    }, token)
    expect(cancel.status).toBe(200)

    const after = await apiGet<Overview>('/dashboard/overview', token)
    expect(after.status).toBe(200)
    const listed = (after.body.data?.overdueActions ?? []).map((a) => Number(a.id))
    expect(listed).toContain(openId)
    expect(listed).not.toContain(cancelledActionId)
    // Other test files may add or close overdue actions in parallel, so only
    // check that cancelling did not leave the count higher than before.
    expect(Number(after.body.data?.overdueActionCount)).toBeLessThanOrEqual(countBefore)
  })

  it('stats actionsHealth counts cancelled actions separately', async () => {
    const fx = await getFixtures()
    const statuses = await apiGet<Array<{ id: number; code: string }>>('/lookups/statuses?entityType=action', token)
    const cancelledId = (statuses.body.data ?? []).find((s) => s.code === 'cancelled')?.id
    expect(cancelledId).toBeDefined()

    type Health = { actionsHealth: { open: number; overdue: number; closed: number; cancelled: number } }
    const before = await apiGet<Health>('/dashboard/stats?days=7', token)
    expect(before.status).toBe(200)
    expect(typeof before.body.data!.actionsHealth.cancelled).toBe('number')
    const cancelledBefore = before.body.data!.actionsHealth.cancelled

    const created = await apiPost<{ id: number }>('/actions', {
      itemId, title: `Health cancelled ${Date.now()}`, assignedTo: fx.assignedUserId,
    }, token)
    expect(created.status).toBe(201)
    const id = Number(created.body.data?.id)
    actionIds.push(id)

    const cancel = await apiPatch(`/actions/${id}/status`, {
      toStatusId:        cancelledId,
      toStatusCode:      'cancelled',
      fromStatusCode:    'not_started',
      note:              'No longer needed',
      expectedUpdatedAt: await currentVersion(`/actions/${id}`, token),
    }, token)
    expect(cancel.status).toBe(200)

    const after = await apiGet<Health>('/dashboard/stats?days=7', token)
    expect(after.status).toBe(200)
    // Other files may cancel actions in parallel, so only require at least one more.
    expect(after.body.data!.actionsHealth.cancelled).toBeGreaterThanOrEqual(cancelledBefore + 1)
  })
})
