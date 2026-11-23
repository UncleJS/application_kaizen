import { describe, it, expect, beforeAll, afterAll } from 'bun:test'
import { apiGet, apiPost, apiPatch, apiDelete, apiPatchVersioned } from './helpers/client'
import { loginAsAdmin } from './helpers/auth'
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

  it('DELETE /waste/:id — archives waste entry', async () => {
    const { status } = await apiDelete(`/waste/${wasteId}`, token)
    expect(status).toBe(200)
  })

  it('requires auth', async () => {
    const { status } = await apiGet('/waste')
    expect(status).toBe(401)
  })
})
