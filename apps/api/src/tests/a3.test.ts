import { describe, it, expect, beforeAll, afterAll } from 'bun:test'
import { apiGet, apiPost, apiPatch, apiDelete, apiPatchVersioned } from './helpers/client'
import { loginAsAdmin } from './helpers/auth'
import { getFixtures } from './helpers/fixtures'

type A3 = { id: number; title: string; [k: string]: unknown }

describe('a3', () => {
  let token: string
  let a3Id: number | null = null

  beforeAll(async () => {
    token = await loginAsAdmin()
  })

  afterAll(async () => {
    if (a3Id) await apiDelete(`/a3/${a3Id}`, token)
  })

  it('GET /a3 — returns list', async () => {
    const { status, body } = await apiGet('/a3', token)
    expect(status).toBe(200)
    expect(Array.isArray(body.data)).toBe(true)
  })

  it('POST /a3 — creates A3 report', async () => {
    const fx = await getFixtures()
    const { status, body } = await apiPost('/a3', {
      title:      'Test A3 Report',
      statusId:   fx.a3StatusId,
      assignedTo: fx.assignedUserId,
      background: 'Problem defined in test',
    }, token)
    expect(status).toBe(201)
    expect(body.success).toBe(true)
    a3Id = Number((body.data as A3).id)
    expect(a3Id).toBeGreaterThan(0)
  })

  it('GET /a3/:id — returns A3 report', async () => {
    const { status, body } = await apiGet(`/a3/${a3Id}`, token)
    expect(status).toBe(200)
    expect((body.data as A3).id).toBe(a3Id!)
  })

  it('PATCH /a3/:id — updates A3 report', async () => {
    const { status, body } = await apiPatchVersioned(`/a3/${a3Id}`, {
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
