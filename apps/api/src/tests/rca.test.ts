import { describe, it, expect, beforeAll, afterAll } from 'bun:test'
import { apiGet, apiPost, apiPut, apiPatch, apiDelete } from './helpers/client'
import { loginAsAdmin } from './helpers/auth'
import { getFixtures } from './helpers/fixtures'

type Rca = { id: number; name: string; [k: string]: unknown }
type Item = { id: number }

describe('rca', () => {
  let token: string
  let rcaId: number | null = null
  let seedItemId: number | null = null

  beforeAll(async () => {
    token = await loginAsAdmin()
  })

  afterAll(async () => {
    if (rcaId) await apiDelete(`/rca/${rcaId}`, token)
    if (seedItemId) await apiDelete(`/items/${seedItemId}`, token)
  })

  it('GET /rca — returns list', async () => {
    const { status, body } = await apiGet('/rca', token)
    expect(status).toBe(200)
    expect(Array.isArray(body.data)).toBe(true)
  })

  it('POST /rca — creates RCA', async () => {
    const fx = await getFixtures()

    const itemRes = await apiPost<Item>('/items', {
      title: `Seed item for RCA ${Date.now()}`,
      itemTypeId: fx.defaultItemTypeId,
      statusId: fx.openStatusId,
      assignedTo: fx.assignedUserId,
    }, token)
    expect(itemRes.status).toBe(201)
    const itemId = Number(itemRes.body.data?.id)
    expect(itemId).toBeGreaterThan(0)
    seedItemId = itemId

    const { status, body } = await apiPost('/rca', {
      itemId,
      name: 'Investigate recurring defect',
      problemStatement: 'Root cause analysis test problem statement',
      methodId:    fx.defaultRcaMethodId,
      statusId:    fx.openStatusId,
      assignedTo:  fx.assignedUserId,
      notes: 'Initial RCA notes',
    }, token)
    expect(status).toBe(201)
    expect(body.success).toBe(true)
    rcaId = Number((body.data as Rca).id)
  })

  it('GET /rca/:id — returns RCA', async () => {
    const { status, body } = await apiGet(`/rca/${rcaId}`, token)
    expect(status).toBe(200)
    expect((body.data as Rca).id).toBe(rcaId)
  })

  it('PATCH /rca/:id — updates RCA', async () => {
    const { status, body } = await apiPatch(`/rca/${rcaId}`, {
      notes: 'Updated RCA',
    }, token)
    expect(status).toBe(200)
    expect((body.data as { notes: string }).notes).toBe('Updated RCA')
  })

  it('PUT /rca/:id/whys — sets 5-whys', async () => {
    const { status, body } = await apiPut(`/rca/${rcaId}/whys`, {
      whys: [
        { why: 'Why 1', because: 'Because 1' },
        { why: 'Why 2', because: 'Because 2' },
        { why: 'Why 3', because: 'Because 3' },
      ],
    }, token)
    expect(status).toBe(200)
    expect(body.success).toBe(true)
  })

  it('PUT /rca/:id/contributors — sets contributors', async () => {
    const categories = await apiGet<Array<{ id: number }>>('/lookups/rca-categories', token)
    expect(categories.status).toBe(200)
    const categoryId = Number(categories.body.data?.[0]?.id ?? 0)
    expect(categoryId).toBeGreaterThan(0)

    const { status, body } = await apiPut(`/rca/${rcaId}/contributors`, {
      contributors: [{ categoryId, factor: 'People skill gap' }],
    }, token)
    expect(status).toBe(200)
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
