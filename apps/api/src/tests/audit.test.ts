import { describe, it, expect, beforeAll, afterAll } from 'bun:test'
import { apiGet, apiPost, apiPatch, apiDelete, apiPatchVersioned } from './helpers/client'
import { loginAsAdmin } from './helpers/auth'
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
