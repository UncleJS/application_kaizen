import { afterAll, beforeAll, describe, expect, it } from 'bun:test'
import { apiDelete, apiGet, apiPost } from './helpers/client'
import { loginAsAdmin, loginAsManager, loginAsViewer } from './helpers/auth'
import { getFixtures } from './helpers/fixtures'

describe('role access controls', () => {
  let adminToken = ''
  let managerToken = ''
  let viewerToken = ''
  let managerCreatedItemId: number | null = null

  beforeAll(async () => {
    ;[adminToken, managerToken, viewerToken] = await Promise.all([
      loginAsAdmin(),
      loginAsManager(),
      loginAsViewer(),
    ])
  })

  afterAll(async () => {
    if (managerCreatedItemId) {
      await apiDelete(`/items/${managerCreatedItemId}`, adminToken)
    }
  })

  it('viewer can read but cannot create items', async () => {
    const listRes = await apiGet('/items', viewerToken)
    expect(listRes.status).toBe(200)

    const fx = await getFixtures()
    const createRes = await apiPost('/items', {
      title: `Viewer blocked item ${Date.now()}`,
      itemTypeId: fx.defaultItemTypeId,
      statusId: fx.openStatusId,
      assignedTo: fx.assignedUserId,
    }, viewerToken)

    expect(createRes.status).toBe(403)
    expect(createRes.body.success).toBe(false)
  })

  it('manager can create item but cannot create tenants', async () => {
    const fx = await getFixtures()
    const createRes = await apiPost('/items', {
      title: `Manager item ${Date.now()}`,
      itemTypeId: fx.defaultItemTypeId,
      statusId: fx.openStatusId,
      assignedTo: fx.assignedUserId,
    }, managerToken)

    expect(createRes.status).toBe(201)
    managerCreatedItemId = Number((createRes.body.data as { id: number })?.id)
    expect(managerCreatedItemId).toBeGreaterThan(0)

    const deleteRes = await apiDelete(`/items/${managerCreatedItemId}`, managerToken)
    expect(deleteRes.status).toBe(200)

    const tenantRes = await apiPost('/tenants', {
      name: `Manager blocked tenant ${Date.now()}`,
      slug: `mgr-blocked-${Date.now()}`,
    }, managerToken)
    expect(tenantRes.status).toBe(403)
    expect(tenantRes.body.success).toBe(false)
  })
})
