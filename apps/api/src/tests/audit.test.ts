import { describe, it, expect, beforeAll, afterAll } from 'bun:test'
import { apiGet, apiPost, apiPatch, apiDelete } from './helpers/client'
import { loginAsAdmin } from './helpers/auth'
import { getFixtures } from './helpers/fixtures'

type Template = { id: number; name: string; [k: string]: unknown }
type Run = { id: number; templateId: number; [k: string]: unknown }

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
    expect((body.data as Template).id).toBe(templateId)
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
      statusId: fx.openStatusId,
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
    expect((body.data as Run).id).toBe(runId)
  })

  it('PATCH /audit-checklists/runs/:id — updates run metadata', async () => {
    const { status, body } = await apiPatch(`/audit-checklists/runs/${runId}`, {
      notes: 'Updated by test',
    }, token)
    expect(status).toBe(200)
    expect(body.success).toBe(true)
  })

  it('DELETE /audit-checklists/runs/:id — archives run', async () => {
    const { status } = await apiDelete(`/audit-checklists/runs/${runId}`, token)
    expect(status).toBe(200)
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
