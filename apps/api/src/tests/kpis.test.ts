import { describe, it, expect, beforeAll, afterAll } from 'bun:test'
import { apiGet, apiPost, apiPatch, apiDelete, apiPatchVersioned } from './helpers/client'
import { loginAsAdmin } from './helpers/auth'
import { getFixtures } from './helpers/fixtures'

type Kpi = { id: number; name: string; [k: string]: unknown }
type KpiEntry = { id: number; value: number; [k: string]: unknown }

describe('kpis', () => {
  let token: string
  let kpiId: number | null = null
  let entryId: number | null = null

  beforeAll(async () => {
    token = await loginAsAdmin()
  })

  afterAll(async () => {
    if (kpiId) await apiDelete(`/kpis/${kpiId}`, token)
  })

  it('GET /kpis — returns list', async () => {
    const { status, body } = await apiGet('/kpis', token)
    expect(status).toBe(200)
    expect(Array.isArray(body.data)).toBe(true)
  })

  it('POST /kpis — creates KPI', async () => {
    const fx = await getFixtures()
    const { status, body } = await apiPost('/kpis', {
      name:        'Test KPI',
      assignedTo:  fx.assignedUserId,
      unit:        '%',
      targetValue: '95',
      direction:   'higher_better',
    }, token)
    expect(status).toBe(201)
    expect(body.success).toBe(true)
    kpiId = Number((body.data as Kpi).id)
    expect(kpiId).toBeGreaterThan(0)
  })

  it('GET /kpis/:id — returns KPI', async () => {
    const { status, body } = await apiGet(`/kpis/${kpiId}`, token)
    expect(status).toBe(200)
    expect((body.data as Kpi).id).toBe(kpiId!)
  })

  it('PATCH /kpis/:id — updates KPI', async () => {
    const { status, body } = await apiPatchVersioned(`/kpis/${kpiId}`, {
      name: 'Updated KPI',
    }, token)
    expect(status).toBe(200)
    expect((body.data as Kpi).name).toBe('Updated KPI')
  })

  it('POST /kpis/:id/entries — adds a KPI entry', async () => {
    const { status, body } = await apiPost(`/kpis/${kpiId}/entries`, {
      value:       '87.5',
      note:        'Recorded from test',
      recordedAt:  new Date().toISOString().slice(0, 10),
    }, token)
    expect(status).toBe(201)
    expect(body.success).toBe(true)
    entryId = Number((body.data as KpiEntry).id)
  })

  it('GET /kpis/:id/entries — returns entries list', async () => {
    const { status, body } = await apiGet(`/kpis/${kpiId}/entries`, token)
    expect(status).toBe(200)
    expect(Array.isArray(body.data)).toBe(true)
  })

  it('DELETE /kpis/:id — archives KPI', async () => {
    const { status } = await apiDelete(`/kpis/${kpiId}`, token)
    expect(status).toBe(200)
  })

  it('requires auth', async () => {
    const { status } = await apiGet('/kpis')
    expect(status).toBe(401)
  })
})
