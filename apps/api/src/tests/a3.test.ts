import { describe, it, expect, beforeAll, afterAll } from 'bun:test'
import { apiGet, apiPost, apiPatch, apiDelete, apiPatchVersioned } from './helpers/client'
import { loginAsAdmin, loginAsContributor, loginAsManager } from './helpers/auth'
import { expectSortKeys, expectOrdered } from './helpers/sort'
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

  it('POST /a3 — defaults to Draft when statusId is omitted', async () => {
    const fx = await getFixtures()
    const { status, body } = await apiPost<A3>('/a3', {
      title:      'A3 without a status',
      assignedTo: fx.assignedUserId,
    }, token)
    expect(status).toBe(201)
    expect(body.data?.statusId).toBe(fx.a3StatusId)
    await apiDelete(`/a3/${body.data?.id}`, token)
  })

  it('POST /a3 — may start In Review but never Approved or Closed', async () => {
    const fx = await getFixtures()
    const statuses = await apiGet<Array<{ id: number; code: string }>>('/lookups/statuses?entityType=a3', token)
    const byCode = new Map((statuses.body.data ?? []).map((s) => [s.code, s.id]))

    const inReview = await apiPost<A3>('/a3', {
      title:      'A3 starting in review',
      statusId:   byCode.get('in_review'),
      assignedTo: fx.assignedUserId,
    }, token)
    expect(inReview.status).toBe(201)
    await apiDelete(`/a3/${inReview.body.data?.id}`, token)

    for (const code of ['approved', 'closed']) {
      const { status, body } = await apiPost('/a3', {
        title:      `A3 starting ${code}`,
        statusId:   byCode.get(code),
        assignedTo: fx.assignedUserId,
      }, token)
      expect(status).toBe(422)
      expect(body.error?.code).toBe('INVALID_STATUS')
    }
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

describe('a3 — server-side sorting', () => {
  let token: string

  beforeAll(async () => {
    token = await loginAsAdmin()
  })

  it('GET /a3 accepts every sort key and refuses an unknown one', async () => {
    await expectSortKeys('/a3', ['title', 'status', 'owner', 'goal', 'updated'], token)
  })

  it('GET /a3 orders by updated across the result set', async () => {
    await expectOrdered('/a3', 'updated', 'updatedAt', token)
  })
})

describe('a3 — only a manager may approve or close', () => {
  it('refuses a contributor moving an A3 to Approved or Closed and lets a manager or admin do it', async () => {
    const admin       = await loginAsAdmin()
    const manager     = await loginAsManager()
    const contributor = await loginAsContributor()
    const fx = await getFixtures()
    const statuses = await apiGet<Array<{ id: number; code: string }>>('/lookups/statuses?entityType=a3', admin)
    const byCode = new Map((statuses.body.data ?? []).map((s) => [s.code, s.id]))
    for (const code of ['draft', 'in_review', 'approved', 'closed']) expect(byCode.get(code)).toBeDefined()

    const created = await apiPost<A3>('/a3', {
      title:      `A3 manager status guard ${Date.now()}`,
      assignedTo: fx.assignedUserId,
    }, admin)
    expect(created.status).toBe(201)
    const id = created.body.data!.id
    const path = `/a3/${id}`
    const statusOf = async () => (await apiGet<A3>(path, admin)).body.data?.statusId

    try {
      // A contributor can still move a report between Draft and In Review.
      const review = await apiPatchVersioned(path, { statusId: byCode.get('in_review') }, contributor)
      expect(review.status).toBe(200)

      for (const code of ['approved', 'closed']) {
        const denied = await apiPatchVersioned(path, { statusId: byCode.get(code) }, contributor)
        expect(denied.status).toBe(403)
        expect(await statusOf()).toBe(byCode.get('in_review'))
      }

      const approved = await apiPatchVersioned(path, { statusId: byCode.get('approved') }, manager)
      expect(approved.status).toBe(200)
      expect(await statusOf()).toBe(byCode.get('approved'))

      // Saving other fields while the status stays Approved is still allowed.
      const keep = await apiPatchVersioned(path, { statusId: byCode.get('approved'), title: 'Still approved' }, contributor)
      expect(keep.status).toBe(200)

      const closedByContributor = await apiPatchVersioned(path, { statusId: byCode.get('closed') }, contributor)
      expect(closedByContributor.status).toBe(403)

      const closed = await apiPatchVersioned(path, { statusId: byCode.get('closed') }, admin)
      expect(closed.status).toBe(200)
      expect(await statusOf()).toBe(byCode.get('closed'))

      // Moving back out of Closed stays open to contributors.
      const reopened = await apiPatchVersioned(path, { statusId: byCode.get('in_review') }, contributor)
      expect(reopened.status).toBe(200)
    } finally {
      await apiDelete(path, admin)
    }
  })
})
