import { describe, it, expect, beforeAll } from 'bun:test'
import { apiGet, apiPost, apiPut, apiDelete } from './helpers/client'
import { loginAsAdmin } from './helpers/auth'

type A3 = { id: number; title: string; [k: string]: unknown }

describe('a3', () => {
  let token: string
  let a3Id: number

  beforeAll(async () => {
    token = await loginAsAdmin()
  })

  it('GET /a3 — returns list', async () => {
    const { status, body } = await apiGet('/a3', token)
    expect(status).toBe(200)
    expect(Array.isArray(body.data)).toBe(true)
  })

  it('POST /a3 — creates A3 report', async () => {
    const { status, body } = await apiPost('/a3', {
      title:            'Test A3 Report',
      problemStatement: 'Problem defined in test',
    }, token)
    expect(status).toBe(201)
    expect(body.success).toBe(true)
    a3Id = (body.data as A3).id
    expect(a3Id).toBeGreaterThan(0)
  })

  it('GET /a3/:id — returns A3 report', async () => {
    const { status, body } = await apiGet(`/a3/${a3Id}`, token)
    expect(status).toBe(200)
    expect((body.data as A3).id).toBe(a3Id)
  })

  it('PUT /a3/:id — updates A3 report', async () => {
    const { status, body } = await apiPut(`/a3/${a3Id}`, {
      title: 'Updated A3 Report',
    }, token)
    expect(status).toBe(200)
    expect((body.data as A3).title).toBe('Updated A3 Report')
  })

  it('DELETE /a3/:id — archives A3 report', async () => {
    const { status } = await apiDelete(`/a3/${a3Id}`, token)
    expect(status).toBe(200)
  })

  it('requires auth', async () => {
    const { status } = await apiGet('/a3')
    expect(status).toBe(401)
  })
})
