import { describe, it, expect, beforeAll } from 'bun:test'
import { apiGet, apiPost, apiPut, apiDelete } from './helpers/client'
import { loginAsAdmin } from './helpers/auth'

type Template = { id: number; title: string; [k: string]: unknown }
type Run = { id: number; templateId: number; [k: string]: unknown }

describe('audit', () => {
  let token: string
  let templateId: number
  let runId: number

  beforeAll(async () => {
    token = await loginAsAdmin()
  })

  // ─── Templates ──────────────────────────────────────────────────────────────

  it('GET /audit/templates — returns list', async () => {
    const { status, body } = await apiGet('/audit/templates', token)
    expect(status).toBe(200)
    expect(Array.isArray(body.data)).toBe(true)
  })

  it('POST /audit/templates — creates template', async () => {
    const { status, body } = await apiPost('/audit/templates', {
      title:       'Test Audit Template',
      description: 'Template created by bun:test',
      sections:    [{ title: 'Section 1', items: [{ question: 'Q1' }] }],
    }, token)
    expect(status).toBe(201)
    expect(body.success).toBe(true)
    templateId = (body.data as Template).id
    expect(templateId).toBeGreaterThan(0)
  })

  it('GET /audit/templates/:id — returns template', async () => {
    const { status, body } = await apiGet(`/audit/templates/${templateId}`, token)
    expect(status).toBe(200)
    expect((body.data as Template).id).toBe(templateId)
  })

  it('PUT /audit/templates/:id — updates template', async () => {
    const { status, body } = await apiPut(`/audit/templates/${templateId}`, {
      title: 'Updated Audit Template',
    }, token)
    expect(status).toBe(200)
    expect((body.data as Template).title).toBe('Updated Audit Template')
  })

  // ─── Runs ────────────────────────────────────────────────────────────────────

  it('GET /audit/runs — returns list', async () => {
    const { status, body } = await apiGet('/audit/runs', token)
    expect(status).toBe(200)
    expect(Array.isArray(body.data)).toBe(true)
  })

  it('POST /audit/runs — starts a run from template', async () => {
    const { status, body } = await apiPost('/audit/runs', {
      templateId,
      scheduledAt: new Date().toISOString().slice(0, 10),
    }, token)
    expect(status).toBe(201)
    expect(body.success).toBe(true)
    runId = (body.data as Run).id
    expect(runId).toBeGreaterThan(0)
  })

  it('GET /audit/runs/:id — returns run', async () => {
    const { status, body } = await apiGet(`/audit/runs/${runId}`, token)
    expect(status).toBe(200)
    expect((body.data as Run).id).toBe(runId)
  })

  it('DELETE /audit/runs/:id — archives run', async () => {
    const { status } = await apiDelete(`/audit/runs/${runId}`, token)
    expect(status).toBe(200)
  })

  it('DELETE /audit/templates/:id — archives template', async () => {
    const { status } = await apiDelete(`/audit/templates/${templateId}`, token)
    expect(status).toBe(200)
  })

  it('requires auth', async () => {
    const { status } = await apiGet('/audit/templates')
    expect(status).toBe(401)
  })
})
