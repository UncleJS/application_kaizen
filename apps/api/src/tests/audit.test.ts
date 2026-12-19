import { describe, it, expect, beforeAll, afterAll } from 'bun:test'
import { apiGet, apiPost, apiPatch, apiDelete, apiPatchVersioned } from './helpers/client'
import { loginAsAdmin } from './helpers/auth'
import { expectSortKeys, expectOrdered } from './helpers/sort'
import { getFixtures } from './helpers/fixtures'

type Template = { id: number; name: string; [k: string]: unknown }
type Run = { id: number; templateId: number; [k: string]: unknown }
type Pillar = { id: number; label: string }

describe('audit', () => {
  let token: string
  let templateId: number | null = null
  let runId: number | null = null

  beforeAll(async () => {
    token = await loginAsAdmin()
  })

  afterAll(async () => {
    if (runId) await apiDelete(`/audit-checklists/runs/${runId}`, token)
    if (templateId) await apiDelete(`/audit-checklists/templates/${templateId}`, token)
  })

  // ─── Templates ──────────────────────────────────────────────────────────────

  it('GET /audit-checklists/templates — returns list', async () => {
    const { status, body } = await apiGet('/audit-checklists/templates', token)
    expect(status).toBe(200)
    expect(Array.isArray(body.data)).toBe(true)
  })

  it('POST /audit-checklists/templates — creates template', async () => {
    const { status, body } = await apiPost('/audit-checklists/templates', {
      name:        'Test Audit Template',
      description: 'Template created by bun:test',
    }, token)
    expect(status).toBe(201)
    expect(body.success).toBe(true)
    templateId = Number((body.data as Template).id)
    expect(templateId).toBeGreaterThan(0)
  })

  it('GET /audit-checklists/templates/:id — returns template', async () => {
    const { status, body } = await apiGet(`/audit-checklists/templates/${templateId}`, token)
    expect(status).toBe(200)
    expect((body.data as Template).id).toBe(templateId!)
  })

  it('PATCH /audit-checklists/templates/:id — updates template metadata', async () => {
    const areaRes = await apiPost<{ id: number }>('/areas', {
      name: `Audit area ${Date.now()}`,
    }, token)
    expect(areaRes.status).toBe(201)
    const areaId = Number(areaRes.body.data?.id ?? 0)
    expect(areaId).toBeGreaterThan(0)

    const { status, body } = await apiPatch(`/audit-checklists/templates/${templateId}`, {
      description: 'Updated by test',
      areaId,
    }, token)
    expect(status).toBe(200)
    expect(body.success).toBe(true)
    expect(String((body.data as Template).description ?? '')).toContain('Updated by test')
  })

  it('PATCH /audit-checklists/templates/:id — updates checklist items', async () => {
    const pRes = await apiGet<Pillar[]>('/lookups/s-pillars', token)
    expect(pRes.status).toBe(200)
    const pillarId = Number(pRes.body.data?.[0]?.id ?? 0)
    expect(pillarId).toBeGreaterThan(0)

    const patchRes = await apiPatch(`/audit-checklists/templates/${templateId}`, {
      items: [
        {
          sPillarId: pillarId,
          question: 'Are tools labelled and stored correctly?',
          guidance: 'Check labels, shadow boards, and consistency',
          maxScore: 5,
        },
      ],
    }, token)

    expect(patchRes.status).toBe(200)
    expect(patchRes.body.success).toBe(true)

    const getRes = await apiGet(`/audit-checklists/templates/${templateId}`, token)
    expect(getRes.status).toBe(200)
    const items = (getRes.body.data as Template).items as Array<Record<string, unknown>>
    expect(Array.isArray(items)).toBe(true)
    expect(items.length).toBeGreaterThan(0)
    expect(String(items[0]?.question ?? '')).toContain('tools labelled')
  })

  it('POST /audit-checklists/templates — rejects an unknown pillar', async () => {
    const { status, body } = await apiPost('/audit-checklists/templates', {
      name: 'Bad pillar template',
      items: [{ sPillarId: 999999, question: 'Is this pillar real?', maxScore: 5 }],
    }, token)
    expect(status).toBe(422)
    expect(body.success).toBe(false)
  })

  // ─── Runs ────────────────────────────────────────────────────────────────────

  it('GET /audit-checklists/runs — returns list', async () => {
    const { status, body } = await apiGet('/audit-checklists/runs', token)
    expect(status).toBe(200)
    expect(Array.isArray(body.data)).toBe(true)
  })

  it('POST /audit-checklists/runs — starts a run from template', async () => {
    const fx = await getFixtures()
    const { status, body } = await apiPost('/audit-checklists/runs', {
      templateId,
      statusId: fx.auditRunStatusId,
      assignedTo: fx.assignedUserId,
      scheduledAt: new Date().toISOString().slice(0, 10),
    }, token)
    expect(status).toBe(201)
    expect(body.success).toBe(true)
    runId = Number((body.data as Run).id)
    expect(runId).toBeGreaterThan(0)
  })

  it('GET /audit-checklists/runs/:id — returns run', async () => {
    const { status, body } = await apiGet(`/audit-checklists/runs/${runId}`, token)
    expect(status).toBe(200)
    expect((body.data as Run).id).toBe(runId!)
  })

  it('POST /audit-checklists/runs/:id/backfill-items — idempotent when run already has items', async () => {
    const { status, body } = await apiPost(`/audit-checklists/runs/${runId}/backfill-items`, {}, token)
    expect(status).toBe(200)
    expect(body.success).toBe(true)
    expect(Number((body.data as Record<string, unknown>).inserted ?? -1)).toBe(0)
  })

  it('PATCH /audit-checklists/runs/:id — updates run metadata', async () => {
    const { status, body } = await apiPatchVersioned(`/audit-checklists/runs/${runId}`, {
      notes: 'Updated by test',
    }, token)
    expect(status).toBe(200)
    expect(body.success).toBe(true)
  })

  it('DELETE /audit-checklists/runs/:id — archives run', async () => {
    const { status } = await apiDelete(`/audit-checklists/runs/${runId}`, token)
    expect(status).toBe(200)
  })

  it('PATCH /audit-checklists/runs/:id — rejects an archived run', async () => {
    const { status, body } = await apiPatchVersioned(`/audit-checklists/runs/${runId}`, {
      notes: 'Should not land',
    }, token)
    expect(status).toBe(409)
    expect(body.success).toBe(false)
  })

  it('DELETE /audit-checklists/templates/:id — archives template', async () => {
    const { status } = await apiDelete(`/audit-checklists/templates/${templateId}`, token)
    expect(status).toBe(200)
  })

  it('requires auth', async () => {
    const { status } = await apiGet('/audit-checklists/templates')
    expect(status).toBe(401)
  })
})

describe('audit — removed template questions keep their text on runs', () => {
  let token: string
  let templateId: number | null = null
  let runId: number | null = null

  beforeAll(async () => {
    token = await loginAsAdmin()
  })

  afterAll(async () => {
    if (runId) await apiDelete(`/audit-checklists/runs/${runId}`, token)
    if (templateId) await apiDelete(`/audit-checklists/templates/${templateId}`, token)
  })

  it('GET /audit-checklists/runs/:id — returns the question for an item removed from the template', async () => {
    const fx = await getFixtures()
    const pRes = await apiGet<Pillar[]>('/lookups/s-pillars', token)
    const pillarId = Number(pRes.body.data?.[0]?.id ?? 0)
    expect(pillarId).toBeGreaterThan(0)

    const created = await apiPost<Template>('/audit-checklists/templates', {
      name: `Removed question template ${Date.now()}`,
      items: [
        { sPillarId: pillarId, question: 'Is the floor free of clutter?', maxScore: 5 },
        { sPillarId: pillarId, question: 'Are the red-tag items removed?', maxScore: 3 },
      ],
    }, token)
    expect(created.status).toBe(201)
    templateId = Number(created.body.data?.id)

    const tmpl = await apiGet<Template>(`/audit-checklists/templates/${templateId}`, token)
    const tmplItems = (tmpl.body.data?.items ?? []) as Array<{ id: number; question: string; sPillarId: number; maxScore: number }>
    expect(tmplItems).toHaveLength(2)
    const [kept, removed] = tmplItems

    const run = await apiPost<Run>('/audit-checklists/runs', {
      templateId,
      statusId: fx.auditRunStatusId,
      assignedTo: fx.assignedUserId,
      scheduledAt: new Date().toISOString().slice(0, 10),
    }, token)
    expect(run.status).toBe(201)
    runId = Number(run.body.data?.id)

    const scored = await apiPatch(`/audit-checklists/runs/${runId}/score`, {
      scores: [
        { templateItemId: kept.id, score: 4, note: '' },
        { templateItemId: removed.id, score: 2, note: '' },
      ],
      markComplete: false,
    }, token)
    expect(scored.status).toBe(200)

    // Remove the second question from the template (it is deactivated, not deleted).
    const patched = await apiPatch(`/audit-checklists/templates/${templateId}`, {
      items: [{ id: kept.id, sPillarId: kept.sPillarId, question: kept.question, maxScore: kept.maxScore }],
    }, token)
    expect(patched.status).toBe(200)

    // The template now lists only the active question ...
    const after = await apiGet<Template>(`/audit-checklists/templates/${templateId}`, token)
    const activeItems = (after.body.data?.items ?? []) as Array<{ id: number }>
    expect(activeItems.map((i) => i.id)).toEqual([kept.id])

    // ... but the run still shows the text of every item it scored.
    const got = await apiGet<Run>(`/audit-checklists/runs/${runId}`, token)
    expect(got.status).toBe(200)
    const runItems = (got.body.data?.items ?? []) as Array<{
      templateItemId: number; question: string | null; maxScore: number | null; itemIsActive: boolean | null; score: number | null
    }>
    expect(runItems).toHaveLength(2)
    const removedRow = runItems.find((i) => i.templateItemId === removed.id)
    expect(removedRow?.question).toBe('Are the red-tag items removed?')
    expect(removedRow?.maxScore).toBe(3)
    expect(removedRow?.score).toBe(2)
    expect(Boolean(removedRow?.itemIsActive)).toBe(false)
    const keptRow = runItems.find((i) => i.templateItemId === kept.id)
    expect(keptRow?.question).toBe('Is the floor free of clutter?')
    expect(Boolean(keptRow?.itemIsActive)).toBe(true)
  })

  it('POST /audit-checklists/runs — a new run uses active questions only', async () => {
    const fx = await getFixtures()
    const run = await apiPost<Run>('/audit-checklists/runs', {
      templateId,
      statusId: fx.auditRunStatusId,
      assignedTo: fx.assignedUserId,
      scheduledAt: new Date().toISOString().slice(0, 10),
    }, token)
    expect(run.status).toBe(201)
    const newRunId = Number(run.body.data?.id)
    const got = await apiGet<Run>(`/audit-checklists/runs/${newRunId}`, token)
    const items = (got.body.data?.items ?? []) as Array<{ question: string }>
    expect(items.map((i) => i.question)).toEqual(['Is the floor free of clutter?'])
    await apiDelete(`/audit-checklists/runs/${newRunId}`, token)
  })
})

describe('audit — server-side sorting', () => {
  let token: string

  beforeAll(async () => {
    token = await loginAsAdmin()
  })

  it('GET /audit-checklists/templates accepts every sort key and refuses an unknown one', async () => {
    await expectSortKeys('/audit-checklists/templates', ['name', 'description', 'area', 'active', 'updated'], token)
  })

  it('GET /audit-checklists/templates orders by updated across the result set', async () => {
    await expectOrdered('/audit-checklists/templates', 'updated', 'updatedAt', token)
  })

  it('GET /audit-checklists/runs accepts every sort key and refuses an unknown one', async () => {
    await expectSortKeys('/audit-checklists/runs', ['template', 'status', 'score', 'auditor', 'conducted'], token)
  })

  it('GET /audit-checklists/runs orders by conducted across the result set', async () => {
    await expectOrdered('/audit-checklists/runs', 'conducted', 'conductedAt', token)
  })
})
