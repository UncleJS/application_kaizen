import { describe, it, expect, beforeAll, afterAll } from 'bun:test'
import { apiGet, apiPost, apiPatch, apiDelete, apiPatchVersioned } from './helpers/client'
import { loginAsAdmin } from './helpers/auth'
import { expectSortKeys, expectOrdered } from './helpers/sort'
import { getFixtures } from './helpers/fixtures'

type Waste = { id: number; description: string; [k: string]: unknown }

describe('waste', () => {
  let token: string
  let wasteId: number | null = null

  beforeAll(async () => {
    token = await loginAsAdmin()
  })

  afterAll(async () => {
    if (wasteId) await apiDelete(`/waste/${wasteId}`, token)
  })

  it('GET /waste — returns list', async () => {
    const { status, body } = await apiGet('/waste', token)
    expect(status).toBe(200)
    expect(Array.isArray(body.data)).toBe(true)
  })

  it('POST /waste — creates waste entry', async () => {
    const fx = await getFixtures()
    const { status, body } = await apiPost('/waste', {
      wasteTypeId: fx.defaultWasteTypeId,
      description: 'Observed waste in process',
      statusId:    fx.openStatusId,
      assignedTo:  fx.assignedUserId,
    }, token)
    expect(status).toBe(201)
    expect(body.success).toBe(true)
    wasteId = Number((body.data as Waste).id)
    expect(wasteId).toBeGreaterThan(0)
  })

  it('GET /waste/:id — returns waste entry', async () => {
    const { status, body } = await apiGet(`/waste/${wasteId}`, token)
    expect(status).toBe(200)
    expect((body.data as Waste).id).toBe(wasteId!)
  })

  it('PATCH /waste/:id — updates waste entry', async () => {
    const { status, body } = await apiPatchVersioned(`/waste/${wasteId}`, {
      description: 'Updated waste observation',
    }, token)
    expect(status).toBe(200)
    expect((body.data as Waste).description).toBe('Updated waste observation')
  })

  it('area: set on create, changed and cleared on PATCH, rejected when unknown', async () => {
    const fx = await getFixtures()
    const areaRes = await apiPost<{ id: number }>('/areas', { name: `Waste QA Area ${Date.now()}` }, token)
    expect(areaRes.status).toBe(201)
    const areaId = Number(areaRes.body.data!.id)
    let id: number | null = null
    try {
      const created = await apiPost<Waste>('/waste', {
        wasteTypeId: fx.defaultWasteTypeId,
        description: 'Waste with an area',
        statusId:    fx.openStatusId,
        assignedTo:  fx.assignedUserId,
        areaId,
      }, token)
      expect(created.status).toBe(201)
      id = Number(created.body.data!.id)
      expect(created.body.data!.areaId).toBe(areaId)

      const filtered = await apiGet<Waste[]>(`/waste?areaId=${areaId}`, token)
      expect((filtered.body.data ?? []).some(w => Number(w.id) === id)).toBe(true)

      const cleared = await apiPatchVersioned<Waste>(`/waste/${id}`, { areaId: null }, token)
      expect(cleared.status).toBe(200)
      expect(cleared.body.data!.areaId).toBeNull()

      const unknown = await apiPatchVersioned(`/waste/${id}`, { areaId: 999999999 }, token)
      expect(unknown.status).toBe(422)
      expect(unknown.body.error?.code).toBe('INVALID_AREA')
    } finally {
      if (id) await apiDelete(`/waste/${id}`, token)
      await apiDelete(`/areas/${areaId}`, token)
    }
  })

  it('DELETE /waste/:id — archives waste entry', async () => {
    const { status } = await apiDelete(`/waste/${wasteId}`, token)
    expect(status).toBe(200)
  })

  it('requires auth', async () => {
    const { status } = await apiGet('/waste')
    expect(status).toBe(401)
  })
})

describe('waste — server-side sorting', () => {
  let token: string

  beforeAll(async () => {
    token = await loginAsAdmin()
  })

  it('GET /waste accepts every sort key and refuses an unknown one', async () => {
    await expectSortKeys('/waste', ['title', 'type', 'category', 'status', 'area', 'observed'], token)
  })

  it('GET /waste orders by observed across the result set', async () => {
    await expectOrdered('/waste', 'observed', 'observedAt', token)
  })
})
