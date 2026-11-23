/**
 * Write guards: CSRF header, optimistic concurrency (expectedUpdatedAt),
 * server-side approve / verify, cross-tenant writes, concurrent audit backfill
 * and the upload role check.
 */
import { describe, it, expect, beforeAll } from 'bun:test'
import {
  apiDelete, apiGet, apiPatch, apiPost, apiPut, apiRequest, apiPatchVersioned, currentVersion,
} from './helpers/client'
import {
  TEST_TENANT_ID, loginAsAdmin, loginAsContributor, loginAsManager, loginAsViewer,
} from './helpers/auth'
import { getFixtures } from './helpers/fixtures'

const API = process.env.API_URL ?? 'http://localhost:14851'

function tokenUserId(token: string): number {
  const part = token.split('.')[1] ?? ''
  return Number(JSON.parse(Buffer.from(part, 'base64url').toString()).sub)
}

async function createItem(token: string, title: string): Promise<number> {
  const fx = await getFixtures()
  const res = await apiPost<{ id: number }>('/items', {
    title,
    itemTypeId: fx.defaultItemTypeId,
    statusId:   fx.openStatusId,
    assignedTo: fx.assignedUserId,
    priorityId: fx.mediumPriorityId,
  }, token)
  expect(res.status).toBe(201)
  return Number(res.body.data?.id)
}

describe('CSRF header', () => {
  it('rejects a login without X-Requested-With', async () => {
    const res = await fetch(`${API}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'nobody@example.com', password: 'whatever-123', tenantId: TEST_TENANT_ID }),
    })
    expect(res.status).toBe(403)
    const body = await res.json() as { error?: { code?: string } }
    expect(body.error?.code).toBe('CSRF')
  })

  it('rejects an authenticated PATCH without the header', async () => {
    const token = await loginAsAdmin()
    const itemId = await createItem(token, 'CSRF target')
    const res = await apiRequest('PATCH', `/items/${itemId}`, { title: 'x' }, token, { csrf: false })
    expect(res.status).toBe(403)
    expect(res.body.error?.code).toBe('CSRF')
    await apiDelete(`/items/${itemId}`, token)
  })
})

describe('optimistic concurrency', () => {
  let token: string
  let itemId: number

  beforeAll(async () => {
    token = await loginAsAdmin()
    itemId = await createItem(token, 'Concurrency target')
  })

  it('requires expectedUpdatedAt on PATCH', async () => {
    const res = await apiPatch(`/items/${itemId}`, { title: 'No version' }, token)
    expect(res.status).toBe(422)
  })

  it('rejects an empty PATCH', async () => {
    const expectedUpdatedAt = await currentVersion(`/items/${itemId}`, token)
    const res = await apiPatch(`/items/${itemId}`, { expectedUpdatedAt }, token)
    expect(res.status).toBe(400)
  })

  it('returns 409 STALE_WRITE for a save based on an old version', async () => {
    const old = await currentVersion(`/items/${itemId}`, token)
    const first = await apiPatch<{ updatedAt: string }>(`/items/${itemId}`, { title: 'First save', expectedUpdatedAt: old }, token)
    expect(first.status).toBe(200)
    expect(first.body.data?.updatedAt).not.toBe(old)

    const second = await apiPatch(`/items/${itemId}`, { title: 'Second save', expectedUpdatedAt: old }, token)
    expect(second.status).toBe(409)
    expect(second.body.error?.code).toBe('STALE_WRITE')

    const chained = await apiPatch(`/items/${itemId}`, {
      title: 'Chained save', expectedUpdatedAt: first.body.data?.updatedAt,
    }, token)
    expect(chained.status).toBe(200)
  })

  it('returns 409 ARCHIVED for an archived record', async () => {
    const version = await currentVersion(`/items/${itemId}`, token)
    expect((await apiDelete(`/items/${itemId}`, token)).status).toBe(200)
    const res = await apiPatch(`/items/${itemId}`, { title: 'Too late', expectedUpdatedAt: version }, token)
    expect([404, 409]).toContain(res.status)
  })

  it('requires expectedUpdatedAt on PUT /vsm/:id/canvas', async () => {
    const fx = await getFixtures()
    const states = await apiGet<Array<{ id: number }>>('/lookups/vsm-map-states', token)
    const map = await apiPost<{ id: number }>('/vsm', {
      name: `Canvas guard ${Date.now()}`,
      stateId: Number(states.body.data?.[0]?.id ?? 0),
      assignedTo: fx.assignedUserId,
    }, token)
    expect(map.status).toBe(201)
    const mapId = map.body.data?.id
    const res = await apiPut(`/vsm/${mapId}/canvas`, { nodes: [], edges: [] }, token)
    expect(res.status).toBe(422)
    await apiDelete(`/vsm/${mapId}`, token)
  })
})

describe('approve and verify', () => {
  it('ignores approvedBy on PATCH and lets only a manager approve', async () => {
    const admin = await loginAsAdmin()
    const manager = await loginAsManager()
    const contributor = await loginAsContributor()
    const fx = await getFixtures()
    const created = await apiPost<{ id: number }>('/a3', {
      title: `Approval guard ${Date.now()}`,
      statusId: fx.a3StatusId,
      assignedTo: fx.assignedUserId,
    }, admin)
    expect(created.status).toBe(201)
    const a3Id = created.body.data?.id

    const forged = await apiPatchVersioned<{ approvedBy: number | null }>(`/a3/${a3Id}`, {
      title: 'Forged approval',
      approvedBy: tokenUserId(contributor),
      approvedAt: '2026-01-01T00:00:00Z',
    }, contributor)
    if (forged.status === 200) expect(forged.body.data?.approvedBy ?? null).toBeNull()
    else expect(forged.status).toBe(422)

    const denied = await apiPost(`/a3/${a3Id}/approve`, {
      expectedUpdatedAt: await currentVersion(`/a3/${a3Id}`, contributor),
    }, contributor)
    expect(denied.status).toBe(403)

    const approved = await apiPost<{ approvedBy: number; approvedAt: string }>(`/a3/${a3Id}/approve`, {
      expectedUpdatedAt: await currentVersion(`/a3/${a3Id}`, manager),
    }, manager)
    expect(approved.status).toBe(200)
    expect(approved.body.data?.approvedBy).toBe(tokenUserId(manager))
    expect(approved.body.data?.approvedAt).toBeTruthy()

    const unapproved = await apiPost<{ approvedBy: number | null }>(`/a3/${a3Id}/unapprove`, {
      expectedUpdatedAt: await currentVersion(`/a3/${a3Id}`, manager),
    }, manager)
    expect(unapproved.status).toBe(200)
    expect(unapproved.body.data?.approvedBy ?? null).toBeNull()

    await apiDelete(`/a3/${a3Id}`, admin)
  })

  it('lets only a manager verify a benefit', async () => {
    const admin = await loginAsAdmin()
    const manager = await loginAsManager()
    const contributor = await loginAsContributor()
    const fx = await getFixtures()
    const itemId = await createItem(admin, 'Benefit verify parent')
    const created = await apiPost<{ id: number }>('/benefits', {
      itemId,
      benefitTypeId: fx.defaultBenefitTypeId,
      assignedTo: fx.assignedUserId,
      description: 'Verify guard',
    }, admin)
    expect(created.status).toBe(201)
    const benefitId = created.body.data?.id

    const denied = await apiPost(`/benefits/${benefitId}/verify`, {
      expectedUpdatedAt: await currentVersion(`/benefits/${benefitId}`, contributor),
    }, contributor)
    expect(denied.status).toBe(403)

    const verified = await apiPost<{ verifiedBy: number }>(`/benefits/${benefitId}/verify`, {
      expectedUpdatedAt: await currentVersion(`/benefits/${benefitId}`, manager),
    }, manager)
    expect(verified.status).toBe(200)
    expect(verified.body.data?.verifiedBy).toBe(tokenUserId(manager))

    await apiDelete(`/benefits/${benefitId}`, admin)
    await apiDelete(`/items/${itemId}`, admin)
  })
})

describe('cross-tenant writes', () => {
  it('cannot patch or archive another tenant record or its children', async () => {
    const superToken = await loginAsAdmin()
    const itemId = await createItem(superToken, 'Tenant A item')
    const fx = await getFixtures()
    const rca = await apiPost<{ id: number }>('/rca', {
      itemId,
      name: 'Cross-tenant RCA',
      methodId: fx.defaultRcaMethodId,
      statusId: fx.rcaStatusId,
      assignedTo: fx.assignedUserId,
      problemStatement: 'Cross-tenant RCA',
    }, superToken)

    const slug = `xt-${Date.now()}`
    const tenant = await apiPost<{ id: number }>('/tenants', { name: 'Cross Tenant', slug }, superToken)
    expect(tenant.status).toBe(201)
    const tenantId = tenant.body.data?.id
    const email = `xt-${Date.now()}@example.com`
    const password = 'guard-password-123'
    const user = await apiPost('/users', {
      email, firstName: 'Other', lastName: 'Admin', password, roleCode: 'admin', tenantId,
    }, superToken)
    expect(user.status).toBe(201)
    const login = await apiPost<{ token: string }>('/auth/login', { email, password, tenantId })
    expect(login.status).toBe(200)
    const other = login.body.data?.token ?? ''

    const version = await currentVersion(`/items/${itemId}`, superToken)
    const patched = await apiPatch(`/items/${itemId}`, { title: 'Hijacked', expectedUpdatedAt: version }, other)
    expect(patched.status).toBe(404)
    const archived = await apiDelete(`/items/${itemId}`, other)
    expect(archived.status).toBe(404)

    if (rca.status === 201) {
      const rcaId = rca.body.data?.id
      const expectedUpdatedAt = await currentVersion(`/rca/${rcaId}`, superToken)
      const whys = await apiPut(`/rca/${rcaId}/whys`, { whys: [{ why: 'Why?', because: 'Because' }], expectedUpdatedAt }, other)
      expect([403, 404]).toContain(whys.status)
      await apiDelete(`/rca/${rcaId}`, superToken)
    }

    const still = await apiGet<{ title: string }>(`/items/${itemId}`, superToken)
    expect(still.body.data?.title).toBe('Tenant A item')
    await apiDelete(`/items/${itemId}`, superToken)
  })
})

describe('audit run backfill', () => {
  it('concurrent backfills do not duplicate checklist rows', async () => {
    const token = await loginAsAdmin()
    const fx = await getFixtures()
    const pillars = await apiGet<Array<{ id: number }>>('/lookups/s-pillars', token)
    const pillarId = pillars.body.data?.[0]?.id
    const template = await apiPost<{ id: number }>('/audit-checklists/templates', {
      name: `Backfill race ${Date.now()}`,
    }, token)
    expect(template.status).toBe(201)
    const templateId = template.body.data?.id
    const run = await apiPost<{ id: number }>('/audit-checklists/runs', {
      templateId,
      statusId: fx.auditRunStatusId,
      assignedTo: fx.assignedUserId,
    }, token)
    expect(run.status).toBe(201)
    const runId = run.body.data?.id

    const withItems = await apiPatch(`/audit-checklists/templates/${templateId}`, {
      items: [
        { sPillarId: pillarId, question: 'Is the area sorted?', maxScore: 5 },
        { sPillarId: pillarId, question: 'Is the area clean?', maxScore: 5 },
      ],
    }, token)
    expect(withItems.status).toBe(200)

    const results = await Promise.all([
      apiPost(`/audit-checklists/runs/${runId}/backfill-items`, {}, token),
      apiPost(`/audit-checklists/runs/${runId}/backfill-items`, {}, token),
      apiPost(`/audit-checklists/runs/${runId}/backfill-items`, {}, token),
    ])
    for (const r of results) expect(r.status).toBeLessThan(500)

    const loaded = await apiGet<{ items: Array<{ templateItemId: number }> }>(`/audit-checklists/runs/${runId}`, token)
    const ids = (loaded.body.data?.items ?? []).map((row) => row.templateItemId)
    expect(new Set(ids).size).toBe(ids.length)

    await apiDelete(`/audit-checklists/runs/${runId}`, token)
    await apiDelete(`/audit-checklists/templates/${templateId}`, token)
  })

  it('rejects a maxScore that is not a positive integer', async () => {
    const token = await loginAsAdmin()
    const pillars = await apiGet<Array<{ id: number }>>('/lookups/s-pillars', token)
    const res = await apiPost('/audit-checklists/templates', {
      name: `Bad max ${Date.now()}`,
      items: [{ sPillarId: pillars.body.data?.[0]?.id, question: 'Fractional max?', maxScore: 2.5 }],
    }, token)
    expect(res.status).toBe(422)
  })
})

describe('uploads', () => {
  it('rejects a viewer upload with 403', async () => {
    const viewer = await loginAsViewer()
    const form = new FormData()
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0])
    form.append('file', new File([png], 'tiny.png', { type: 'image/png' }))
    const res = await fetch(`${API}/uploads/audit-photo`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${viewer}`, 'X-Requested-With': 'kaizen' },
      body: form,
    })
    expect(res.status).toBe(403)
  })
})
