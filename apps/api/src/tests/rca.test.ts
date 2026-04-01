import { describe, it, expect, beforeAll } from 'bun:test'
import { apiGet, apiPost, apiPut, apiDelete } from './helpers/client'
import { loginAsAdmin } from './helpers/auth'
import { getFixtures } from './helpers/fixtures'

type Rca = { id: number; title: string; [k: string]: unknown }

describe('rca', () => {
  let token: string
  let rcaId: number

  beforeAll(async () => {
    token = await loginAsAdmin()
  })

  it('GET /rca — returns list', async () => {
    const { status, body } = await apiGet('/rca', token)
    expect(status).toBe(200)
    expect(Array.isArray(body.data)).toBe(true)
  })

  it('POST /rca — creates RCA', async () => {
    const fx = await getFixtures()
    const { status, body } = await apiPost('/rca', {
      title:       'Test RCA',
      methodId:    fx.defaultRcaMethodId,
      description: 'Root cause analysis test',
    }, token)
    expect(status).toBe(201)
    expect(body.success).toBe(true)
    rcaId = (body.data as Rca).id
  })

  it('GET /rca/:id — returns RCA', async () => {
    const { status, body } = await apiGet(`/rca/${rcaId}`, token)
    expect(status).toBe(200)
    expect((body.data as Rca).id).toBe(rcaId)
  })

  it('PUT /rca/:id — updates RCA', async () => {
    const { status, body } = await apiPut(`/rca/${rcaId}`, {
      title: 'Updated RCA',
    }, token)
    expect(status).toBe(200)
    expect((body.data as Rca).title).toBe('Updated RCA')
  })

  it('POST /rca/:id/whys — sets 5-whys', async () => {
    const { status, body } = await apiPost(`/rca/${rcaId}/whys`, {
      whys: ['Why 1', 'Why 2', 'Why 3'],
    }, token)
    expect([200, 201]).toContain(status)
    expect(body.success).toBe(true)
  })

  it('POST /rca/:id/contributors — sets contributors', async () => {
    const { status, body } = await apiPost(`/rca/${rcaId}/contributors`, {
      contributors: [],
    }, token)
    expect([200, 201]).toContain(status)
    expect(body.success).toBe(true)
  })

  it('DELETE /rca/:id — archives RCA', async () => {
    const { status } = await apiDelete(`/rca/${rcaId}`, token)
    expect(status).toBe(200)
  })

  it('requires auth', async () => {
    const { status } = await apiGet('/rca')
    expect(status).toBe(401)
  })
})
