import { describe, it, expect, beforeAll, afterAll } from 'bun:test'
import { apiGet, apiPost, apiPut, apiPatch, apiDelete, apiPatchVersioned, apiPutVersioned, currentVersion } from './helpers/client'
import { loginAsAdmin, loginAsContributor, loginAsManager } from './helpers/auth'
import { expectSortKeys, expectOrdered } from './helpers/sort'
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
      statusId:    fx.rcaStatusId,
      assignedTo:  fx.assignedUserId,
      notes: 'Initial RCA notes',
    }, token)
    expect(status).toBe(201)
    expect(body.success).toBe(true)
    rcaId = Number((body.data as Rca).id)
  })

  it('POST /rca — defaults to Draft when statusId is omitted', async () => {
    const fx = await getFixtures()
    const { status, body } = await apiPost<Rca>('/rca', {
      itemId:           seedItemId,
      name:             'RCA without a status',
      problemStatement: 'A new RCA should start as a draft',
      methodId:         fx.defaultRcaMethodId,
      assignedTo:       fx.assignedUserId,
    }, token)
    expect(status).toBe(201)
    expect(body.data?.statusId).toBe(fx.rcaStatusId)
    await apiDelete(`/rca/${body.data?.id}`, token)
  })

  it('POST /rca — 422 for any initial status other than Draft', async () => {
    const fx = await getFixtures()
    const statuses = await apiGet<Array<{ id: number; code: string }>>('/lookups/statuses?entityType=rca', token)
    const others = (statuses.body.data ?? []).filter((s) => s.code !== 'draft')
    expect(others.length).toBeGreaterThan(0)
    for (const other of others) {
      const { status, body } = await apiPost('/rca', {
        itemId:           seedItemId,
        name:             `RCA starting ${other.code}`,
        problemStatement: 'Creating an RCA past draft must be refused',
        methodId:         fx.defaultRcaMethodId,
        statusId:         other.id,
        assignedTo:       fx.assignedUserId,
      }, token)
      expect(status).toBe(422)
      expect(body.error?.code).toBe('INVALID_STATUS')
    }
  })

  it('GET /rca/:id — returns RCA', async () => {
    const { status, body } = await apiGet(`/rca/${rcaId}`, token)
    expect(status).toBe(200)
    expect((body.data as Rca).id).toBe(rcaId!)
  })

  it('PATCH /rca/:id — updates RCA', async () => {
    const { status, body } = await apiPatchVersioned(`/rca/${rcaId}`, {
      notes: 'Updated RCA',
    }, token)
    expect(status).toBe(200)
    expect((body.data as { notes: string }).notes).toBe('Updated RCA')
  })

  it('PUT /rca/:id/whys — sets 5-whys and bumps the RCA version', async () => {
    const before = await currentVersion(`/rca/${rcaId}`, token)
    const { status, body } = await apiPut<{ updatedAt: string; whys: unknown[] }>(`/rca/${rcaId}/whys`, {
      whys: [
        { why: 'Why 1', because: 'Because 1' },
        { why: 'Why 2', because: 'Because 2' },
        { why: 'Why 3', because: 'Because 3' },
      ],
      expectedUpdatedAt: before,
    }, token)
    expect(status).toBe(200)
    expect(body.success).toBe(true)
    expect(body.data?.whys).toHaveLength(3)
    expect(typeof body.data?.updatedAt).toBe('string')
    expect(body.data?.updatedAt).not.toBe(before)
    expect(await currentVersion(`/rca/${rcaId}`, token)).toBe(body.data!.updatedAt)
  })

  it('PUT /rca/:id/whys — 422 without expectedUpdatedAt', async () => {
    const { status, body } = await apiPut(`/rca/${rcaId}/whys`, { whys: [] }, token)
    expect(status).toBe(422)
    expect(body.error?.code).toBe('VALIDATION_ERROR')
  })

  it('PUT /rca/:id/whys — 409 STALE_WRITE with an old version', async () => {
    const old = await currentVersion(`/rca/${rcaId}`, token)
    const first = await apiPut(`/rca/${rcaId}/whys`, { whys: [{ why: 'Why A' }], expectedUpdatedAt: old }, token)
    expect(first.status).toBe(200)
    const second = await apiPut(`/rca/${rcaId}/whys`, { whys: [{ why: 'Why B' }], expectedUpdatedAt: old }, token)
    expect(second.status).toBe(409)
    expect(second.body.error?.code).toBe('STALE_WRITE')
    const rca = await apiGet<{ whys: Array<{ why: string }> }>(`/rca/${rcaId}`, token)
    expect(rca.body.data?.whys.map((w) => w.why)).toEqual(['Why A'])
  })

  it('PUT /rca/:id/contributors — sets contributors', async () => {
    const categories = await apiGet<Array<{ id: number }>>('/lookups/rca-categories', token)
    expect(categories.status).toBe(200)
    const categoryId = Number(categories.body.data?.[0]?.id ?? 0)
    expect(categoryId).toBeGreaterThan(0)

    const { status, body } = await apiPutVersioned<{ updatedAt: string; contributors: unknown[] }>(
      `/rca/${rcaId}/contributors`,
      { contributors: [{ categoryId, factor: 'People skill gap' }] },
      token,
      `/rca/${rcaId}`,
    )
    expect(status).toBe(200)
    expect(body.success).toBe(true)
    expect(body.data?.contributors).toHaveLength(1)
    expect(typeof body.data?.updatedAt).toBe('string')
  })

  it('PUT /rca/:id/contributors — 409 STALE_WRITE with an old version, 422 without one', async () => {
    const categories = await apiGet<Array<{ id: number }>>('/lookups/rca-categories', token)
    const categoryId = Number(categories.body.data?.[0]?.id ?? 0)
    const old = await currentVersion(`/rca/${rcaId}`, token)
    const first = await apiPut(`/rca/${rcaId}/contributors`, {
      contributors: [{ categoryId, factor: 'Machine wear' }], expectedUpdatedAt: old,
    }, token)
    expect(first.status).toBe(200)
    const second = await apiPut(`/rca/${rcaId}/contributors`, {
      contributors: [{ categoryId, factor: 'Method drift' }], expectedUpdatedAt: old,
    }, token)
    expect(second.status).toBe(409)
    expect(second.body.error?.code).toBe('STALE_WRITE')
    const missing = await apiPut(`/rca/${rcaId}/contributors`, { contributors: [] }, token)
    expect(missing.status).toBe(422)
  })

  it('PUT /rca/:id/whys — concurrent saves on one version: exactly one wins', async () => {
    const version = await currentVersion(`/rca/${rcaId}`, token)
    const results = await Promise.all([1, 2, 3].map((n) =>
      apiPut(`/rca/${rcaId}/whys`, { whys: [{ why: `Race ${n}` }], expectedUpdatedAt: version }, token)))
    const statuses = results.map((r) => r.status).sort()
    expect(statuses).toEqual([200, 409, 409])
    const rca = await apiGet<{ whys: Array<{ why: string }> }>(`/rca/${rcaId}`, token)
    expect(rca.body.data?.whys).toHaveLength(1)
  })

  it('DELETE /rca/:id — archives RCA', async () => {
    const version = await currentVersion(`/rca/${rcaId}`, token)
    const { status } = await apiDelete(`/rca/${rcaId}`, token)
    expect(status).toBe(200)
    // Child sets cannot change on an archived RCA.
    const whys = await apiPut(`/rca/${rcaId}/whys`, { whys: [], expectedUpdatedAt: version }, token)
    expect(whys.status).toBe(409)
    expect(whys.body.error?.code).toBe('ARCHIVED')
  })

  it('requires auth', async () => {
    const { status } = await apiGet('/rca')
    expect(status).toBe(401)
  })
})

describe('rca — server-side sorting', () => {
  let token: string

  beforeAll(async () => {
    token = await loginAsAdmin()
  })

  it('GET /rca accepts every sort key and refuses an unknown one', async () => {
    await expectSortKeys('/rca', ['id', 'item', 'method', 'status', 'created'], token)
  })

  it('GET /rca orders by id across the result set', async () => {
    await expectOrdered('/rca', 'id', 'id', token)
  })
})

describe('rca — only a manager may approve or close', () => {
  it('refuses a contributor moving an RCA to Approved or Closed and lets a manager or admin do it', async () => {
    const admin       = await loginAsAdmin()
    const manager     = await loginAsManager()
    const contributor = await loginAsContributor()
    const fx = await getFixtures()
    const statuses = await apiGet<Array<{ id: number; code: string }>>('/lookups/statuses?entityType=rca', admin)
    const byCode = new Map((statuses.body.data ?? []).map((s) => [s.code, s.id]))
    for (const code of ['draft', 'in_review', 'approved', 'closed']) expect(byCode.get(code)).toBeDefined()

    const itemRes = await apiPost<Item>('/items', {
      title:      `Seed item for RCA status guard ${Date.now()}`,
      itemTypeId: fx.defaultItemTypeId,
      statusId:   fx.openStatusId,
      assignedTo: fx.assignedUserId,
    }, admin)
    expect(itemRes.status).toBe(201)
    const itemId = Number(itemRes.body.data?.id)

    const created = await apiPost<Rca>('/rca', {
      itemId,
      name:             'RCA manager status guard',
      problemStatement: 'Only a manager may approve or close an RCA',
      methodId:         fx.defaultRcaMethodId,
      assignedTo:       fx.assignedUserId,
    }, admin)
    expect(created.status).toBe(201)
    const path = `/rca/${created.body.data!.id}`
    const statusOf = async () => (await apiGet<Rca>(path, admin)).body.data?.statusId

    try {
      // Draft -> In Review stays open to contributors.
      const review = await apiPatchVersioned(path, { statusId: byCode.get('in_review') }, contributor)
      expect(review.status).toBe(200)

      const denied = await apiPatchVersioned(path, { statusId: byCode.get('approved') }, contributor)
      expect(denied.status).toBe(403)
      expect(await statusOf()).toBe(byCode.get('in_review'))

      const approved = await apiPatchVersioned(path, { statusId: byCode.get('approved') }, manager)
      expect(approved.status).toBe(200)
      expect(await statusOf()).toBe(byCode.get('approved'))

      // Saving other fields while the status stays Approved is still allowed.
      const keep = await apiPatchVersioned(path, { statusId: byCode.get('approved'), notes: 'Still approved' }, contributor)
      expect(keep.status).toBe(200)

      const closeDenied = await apiPatchVersioned(path, { statusId: byCode.get('closed') }, contributor)
      expect(closeDenied.status).toBe(403)
      expect(await statusOf()).toBe(byCode.get('approved'))

      const closed = await apiPatchVersioned(path, { statusId: byCode.get('closed') }, admin)
      expect(closed.status).toBe(200)
      expect(await statusOf()).toBe(byCode.get('closed'))

      // Reopening (Closed -> In Review) stays open to contributors.
      const reopened = await apiPatchVersioned(path, { statusId: byCode.get('in_review') }, contributor)
      expect(reopened.status).toBe(200)
      expect(await statusOf()).toBe(byCode.get('in_review'))
    } finally {
      await apiDelete(path, admin)
      await apiDelete(`/items/${itemId}`, admin)
    }
  })
})
