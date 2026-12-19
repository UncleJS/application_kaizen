import { describe, it, expect, beforeAll, afterAll } from 'bun:test'
import { apiGet, apiPost, apiPatch, apiDelete, apiPatchVersioned } from './helpers/client'
import { loginAsAdmin, loginAsContributor, loginAsViewer } from './helpers/auth'
import { expectSortKeys, expectOrdered } from './helpers/sort'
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

  it('GET /kpis/:id/entries — entries carry note and updatedAt', async () => {
    const { body } = await apiGet<KpiEntry[]>(`/kpis/${kpiId}/entries`, token)
    const entry = (body.data ?? []).find(e => Number(e.id) === entryId)
    expect(entry).toBeDefined()
    expect(entry!.note).toBe('Recorded from test')
    expect(typeof entry!.updatedAt).toBe('string')
  })

  it('PATCH /kpis/:id/entries/:entryId — 422 without expectedUpdatedAt', async () => {
    const { status } = await apiPatch(`/kpis/${kpiId}/entries/${entryId}`, { value: '90' }, token)
    expect(status).toBe(422)
  })

  it('PATCH /kpis/:id/entries/:entryId — corrects value, date and note', async () => {
    const entries = await apiGet<KpiEntry[]>(`/kpis/${kpiId}/entries`, token)
    const before = (entries.body.data ?? []).find(e => Number(e.id) === entryId)!
    const { status, body } = await apiPatch<KpiEntry>(`/kpis/${kpiId}/entries/${entryId}`, {
      value:      '90.25',
      recordedAt: '2026-01-15',
      note:       'Corrected reading',
      expectedUpdatedAt: before.updatedAt,
    }, token)
    expect(status).toBe(200)
    expect(String(body.data!.value)).toBe('90.25')
    expect(body.data!.note).toBe('Corrected reading')
    expect(String(body.data!.recordedAt).slice(0, 10)).toBe('2026-01-15')

    // The old version is now stale.
    const stale = await apiPatch(`/kpis/${kpiId}/entries/${entryId}`, {
      note: 'Second writer',
      expectedUpdatedAt: before.updatedAt,
    }, token)
    expect(stale.status).toBe(409)
    expect(stale.body.error?.code).toBe('STALE_WRITE')

    // '' clears the note.
    const cleared = await apiPatch<KpiEntry>(`/kpis/${kpiId}/entries/${entryId}`, {
      note: '',
      expectedUpdatedAt: body.data!.updatedAt,
    }, token)
    expect(cleared.status).toBe(200)
    expect(cleared.body.data!.note).toBeNull()
  })

  it('PATCH /kpis/:id/entries/:entryId — 422 for a non-numeric value or bad date', async () => {
    const entries = await apiGet<KpiEntry[]>(`/kpis/${kpiId}/entries`, token)
    const current = (entries.body.data ?? []).find(e => Number(e.id) === entryId)!
    const badValue = await apiPatch(`/kpis/${kpiId}/entries/${entryId}`, {
      value: 'about ninety', expectedUpdatedAt: current.updatedAt,
    }, token)
    expect(badValue.status).toBe(422)
    const badDate = await apiPatch(`/kpis/${kpiId}/entries/${entryId}`, {
      recordedAt: '01/15/2026', expectedUpdatedAt: current.updatedAt,
    }, token)
    expect(badDate.status).toBe(422)
  })

  it('PATCH /kpis/:id/entries/:entryId — 404 when the entry belongs to another KPI', async () => {
    const fx = await getFixtures()
    const other = await apiPost<Kpi>('/kpis', { name: 'Other KPI', assignedTo: fx.assignedUserId }, token)
    expect(other.status).toBe(201)
    const otherId = Number(other.body.data!.id)
    try {
      const entries = await apiGet<KpiEntry[]>(`/kpis/${kpiId}/entries`, token)
      const current = (entries.body.data ?? []).find(e => Number(e.id) === entryId)!
      const res = await apiPatch(`/kpis/${otherId}/entries/${entryId}`, {
        value: '1', expectedUpdatedAt: current.updatedAt,
      }, token)
      expect(res.status).toBe(404)
      const del = await apiDelete(`/kpis/${otherId}/entries/${entryId}`, token)
      expect(del.status).toBe(404)
    } finally {
      await apiDelete(`/kpis/${otherId}`, token)
    }
  })

  it('KPI entry edit needs CONTRIBUTOR+, archive needs MANAGER+', async () => {
    const [viewer, contributor] = await Promise.all([loginAsViewer(), loginAsContributor()])
    const entries = await apiGet<KpiEntry[]>(`/kpis/${kpiId}/entries`, token)
    const current = (entries.body.data ?? []).find(e => Number(e.id) === entryId)!
    const viewerPatch = await apiPatch(`/kpis/${kpiId}/entries/${entryId}`, {
      value: '1', expectedUpdatedAt: current.updatedAt,
    }, viewer)
    expect(viewerPatch.status).toBe(403)
    const contributorArchive = await apiDelete(`/kpis/${kpiId}/entries/${entryId}`, contributor)
    expect(contributorArchive.status).toBe(403)
  })

  it('DELETE /kpis/:id/entries/:entryId — archives the entry and hides it', async () => {
    const { status } = await apiDelete(`/kpis/${kpiId}/entries/${entryId}`, token)
    expect(status).toBe(200)

    const list = await apiGet<KpiEntry[]>(`/kpis/${kpiId}/entries`, token)
    expect((list.body.data ?? []).some(e => Number(e.id) === entryId)).toBe(false)

    // Archived entries cannot be edited; archiving again is a no-op.
    const again = await apiDelete(`/kpis/${kpiId}/entries/${entryId}`, token)
    expect(again.status).toBe(200)
    const patch = await apiPatch(`/kpis/${kpiId}/entries/${entryId}`, {
      value: '1', expectedUpdatedAt: new Date().toISOString(),
    }, token)
    expect(patch.status).toBe(409)
    expect(patch.body.error?.code).toBe('ARCHIVED')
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

describe('kpis — server-side sorting', () => {
  let token: string

  beforeAll(async () => {
    token = await loginAsAdmin()
  })

  it('GET /kpis accepts every sort key and refuses an unknown one', async () => {
    await expectSortKeys('/kpis', ['name', 'unit', 'direction', 'target', 'baseline', 'updated'], token)
  })

  it('GET /kpis orders by updated across the result set', async () => {
    await expectOrdered('/kpis', 'updated', 'updatedAt', token)
  })
})
