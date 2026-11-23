import { describe, it, expect } from 'bun:test'
import { apiDelete, apiGet, apiPatch, apiPost, apiPatchVersioned } from './helpers/client'
import { TEST_TENANT_ID, loginAsAdmin } from './helpers/auth'
import { getFixtures } from './helpers/fixtures'

const API = process.env.API_URL ?? 'http://localhost:14851'

describe('production guards', () => {
  it('sets an httpOnly session cookie on login', async () => {
    const token = await loginAsAdmin()
    const res = await fetch(`${API}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'kaizen' },
      body: JSON.stringify({
        email: process.env.TEST_ADMIN_EMAIL ?? process.env.SUPER_ADMIN_EMAIL ?? 'admin@example.com',
        password: process.env.TEST_ADMIN_PASSWORD ?? process.env.SUPER_ADMIN_PASSWORD ?? 'replace_with_strong_password',
        tenantId: TEST_TENANT_ID,
      }),
    })
    const cookie = res.headers.get('set-cookie') ?? ''
    expect(res.status).toBe(200)
    expect(cookie).toContain('kaizen_session=')
    expect(cookie.toLowerCase()).toContain('httponly')
    expect(token.length).toBeGreaterThan(10)
  })

  it('rejects a tenant admin assigning super_admin', async () => {
    const superToken = await loginAsAdmin()
    const email = `guard-admin-${Date.now()}@example.com`
    const password = 'guard-password-123'
    const created = await apiPost('/users', {
      email,
      firstName: 'Guard',
      lastName: 'Admin',
      password,
      roleCode: 'admin',
    }, superToken)
    expect(created.status).toBe(201)

    const login = await apiPost<{ token: string }>('/auth/login', {
      email,
      password,
      tenantId: TEST_TENANT_ID,
    })
    expect(login.status).toBe(200)
    const adminToken = login.body.data?.token ?? ''

    const escalated = await apiPost('/users', {
      email: `guard-root-${Date.now()}@example.com`,
      firstName: 'No',
      lastName: 'Way',
      password: 'guard-password-123',
      roleCode: 'super_admin',
    }, adminToken)
    expect(escalated.status).toBe(403)

    await apiDelete(`/users/${(created.body.data as { userId?: number })?.userId}`, superToken)
  })

  it('invalidates the previous token after a password change', async () => {
    const superToken = await loginAsAdmin()
    const email = `guard-pass-${Date.now()}@example.com`
    const password = 'guard-password-123'
    const created = await apiPost<{ userId: number }>('/users', {
      email,
      firstName: 'Guard',
      lastName: 'Pass',
      password,
      roleCode: 'contributor',
    }, superToken)
    expect(created.status).toBe(201)
    const userId = created.body.data?.userId
    expect(typeof userId).toBe('number')

    const login = await apiPost<{ token: string }>('/auth/login', {
      email, password, tenantId: TEST_TENANT_ID,
    })
    const oldToken = login.body.data?.token ?? ''
    const changed = await apiPatch(`/users/${userId}/password`, {
      newPassword: 'guard-password-456',
    }, superToken)
    expect(changed.status).toBe(200)

    const me = await apiGet('/auth/me', oldToken)
    expect(me.status).toBe(401)
    await apiDelete(`/users/${userId}`, superToken)
  })

  it('refuses to archive a system lookup row', async () => {
    const token = await loginAsAdmin()
    const list = await apiGet<Array<{ id: number; isSystem: boolean }>>('/lookups/manage/priorities', token)
    expect(list.status).toBe(200)
    const system = (list.body.data ?? []).find(row => row.isSystem)
    expect(system).toBeTruthy()
    const archived = await apiDelete(`/lookups/manage/priorities/${system!.id}`, token)
    expect(archived.status).toBe(422)
  })

  it('GET /dashboard/stats returns a window', async () => {
    const token = await loginAsAdmin()
    const { status, body } = await apiGet<{ windowDays: number }>('/dashboard/stats?days=30', token)
    expect(status).toBe(200)
    expect(body.success).toBe(true)
    expect(body.data?.windowDays).toBe(30)
  })

  it('hides another tenant lookup row from manage list', async () => {
    const superToken = await loginAsAdmin()
    const slug = `guard-${Date.now()}`
    const tenant = await apiPost<{ id: number }>('/tenants', {
      name: 'Guard Tenant',
      slug,
    }, superToken)
    expect(tenant.status).toBe(201)
    const tenantId = tenant.body.data?.id
    expect(typeof tenantId).toBe('number')

    const email = `guard-tenant-${Date.now()}@example.com`
    const password = 'guard-password-123'
    const created = await apiPost('/users', {
      email,
      firstName: 'Other',
      lastName: 'Admin',
      password,
      roleCode: 'admin',
      tenantId,
    }, superToken)
    expect(created.status).toBe(201)

    const code = `only_tenant_${Date.now()}`
    const row = await apiPost('/lookups/manage/categories', {
      code,
      label: 'Tenant private category',
    }, superToken)
    expect(row.status).toBe(201)

    const login = await apiPost<{ token: string }>('/auth/login', {
      email, password, tenantId,
    })
    expect(login.status).toBe(200)
    const other = await apiGet<Array<{ code: string }>>('/lookups/manage/categories', login.body.data?.token)
    expect(other.status).toBe(200)
    expect((other.body.data ?? []).some(item => item.code === code)).toBe(false)
  })

  it('invalidates the previous token after a tenant move', async () => {
    const superToken = await loginAsAdmin()
    const slug = `move-${Date.now()}`
    const tenant = await apiPost<{ id: number }>('/tenants', {
      name: 'Move Tenant',
      slug,
    }, superToken)
    expect(tenant.status).toBe(201)
    const tenantId = tenant.body.data?.id

    const email = `guard-move-${Date.now()}@example.com`
    const password = 'guard-password-123'
    const created = await apiPost<{ userId: number }>('/users', {
      email,
      firstName: 'Move',
      lastName: 'Me',
      password,
      roleCode: 'contributor',
    }, superToken)
    expect(created.status).toBe(201)
    const userId = created.body.data?.userId

    const login = await apiPost<{ token: string }>('/auth/login', {
      email, password, tenantId: TEST_TENANT_ID,
    })
    const oldToken = login.body.data?.token ?? ''
    const moved = await apiPatch(`/users/${userId}/tenant`, { tenantId }, superToken)
    expect(moved.status).toBe(200)

    const me = await apiGet('/auth/me', oldToken)
    expect(me.status).toBe(401)
  })

  it('rejects an action linked to another tenant item', async () => {
    const superToken = await loginAsAdmin()
    const fx = await getFixtures()
    const item = await apiPost<{ id: number }>('/items', {
      title: `Foreign item ${Date.now()}`,
      itemTypeId: fx.defaultItemTypeId,
      statusId: fx.openStatusId,
      assignedTo: fx.assignedUserId,
    }, superToken)
    expect(item.status).toBe(201)
    const itemId = item.body.data?.id

    const slug = `fk-${Date.now()}`
    const tenant = await apiPost<{ id: number }>('/tenants', {
      name: 'Foreign Tenant',
      slug,
    }, superToken)
    expect(tenant.status).toBe(201)
    const tenantId = tenant.body.data?.id

    const email = `fk-${Date.now()}@example.com`
    const password = 'guard-password-123'
    const created = await apiPost<{ userId: number }>('/users', {
      email,
      firstName: 'Foreign',
      lastName: 'User',
      password,
      roleCode: 'contributor',
      tenantId,
    }, superToken)
    expect(created.status).toBe(201)
    const userId = created.body.data?.userId

    const login = await apiPost<{ token: string }>('/auth/login', { email, password, tenantId })
    expect(login.status).toBe(200)
    const statuses = await apiGet<Array<{ id: number }>>('/lookups/statuses?entityType=action', login.body.data?.token)
    const statusId = statuses.body.data?.[0]?.id
    const action = await apiPost('/actions', {
      itemId,
      title: 'Cross tenant action',
      statusId,
      assignedTo: userId,
    }, login.body.data?.token)
    expect(action.status).toBe(422)
  })

  it('rejects login and existing tokens for an inactive tenant', async () => {
    const superToken = await loginAsAdmin()
    const slug = `off-${Date.now()}`
    const tenant = await apiPost<{ id: number }>('/tenants', {
      name: 'Inactive Tenant',
      slug,
    }, superToken)
    expect(tenant.status).toBe(201)
    const tenantId = tenant.body.data?.id

    const email = `off-${Date.now()}@example.com`
    const password = 'guard-password-123'
    const created = await apiPost('/users', {
      email,
      firstName: 'Off',
      lastName: 'User',
      password,
      roleCode: 'contributor',
      tenantId,
    }, superToken)
    expect(created.status).toBe(201)

    const login = await apiPost<{ token: string }>('/auth/login', { email, password, tenantId })
    expect(login.status).toBe(200)
    const token = login.body.data?.token ?? ''

    const deactivated = await apiPatch(`/tenants/${tenantId}`, { isActive: false }, superToken)
    expect(deactivated.status).toBe(200)

    const again = await apiPost('/auth/login', { email, password, tenantId })
    expect(again.status).not.toBe(200)
    const me = await apiGet('/auth/me', token)
    expect(me.status).toBe(401)
  })

  it('persists item type on patch and hides archived items', async () => {
    const token = await loginAsAdmin()
    const fx = await getFixtures()
    const types = await apiGet<Array<{ id: number }>>('/lookups/item-types', token)
    const typeId = (types.body.data ?? []).find(row => row.id !== fx.defaultItemTypeId)?.id ?? fx.defaultItemTypeId
    const title = `Typed item ${Date.now()}`
    const created = await apiPost<{ id: number }>('/items', {
      title,
      itemTypeId: fx.defaultItemTypeId,
      statusId: fx.openStatusId,
      assignedTo: fx.assignedUserId,
    }, token)
    expect(created.status).toBe(201)
    const itemId = created.body.data?.id

    const patched = await apiPatchVersioned<{ itemTypeId: number }>(`/items/${itemId}`, { itemTypeId: typeId }, token)
    expect(patched.status).toBe(200)
    expect(patched.body.data?.itemTypeId).toBe(typeId)

    const archived = await apiDelete(`/items/${itemId}`, token)
    expect(archived.status).toBe(200)
    const list = await apiGet<Array<{ id: number }>>(`/items?search=${encodeURIComponent(title)}`, token)
    expect(list.status).toBe(200)
    expect((list.body.data ?? []).some(row => row.id === itemId)).toBe(false)
  })

  it('rejects a forged action status and another tenant item type', async () => {
    const token = await loginAsAdmin()
    const fx = await getFixtures()
    const item = await apiPost<{ id: number }>('/items', {
      title: `Status item ${Date.now()}`,
      itemTypeId: fx.defaultItemTypeId,
      statusId: fx.openStatusId,
      assignedTo: fx.assignedUserId,
    }, token)
    expect(item.status).toBe(201)

    const statuses = await apiGet<Array<{ id: number }>>('/lookups/statuses?entityType=action', token)
    const statusId = statuses.body.data?.[0]?.id
    const created = await apiPost<{ id: number; statusId: number }>('/actions', {
      itemId: item.body.data?.id,
      title: 'Status guard action',
      statusId,
      assignedTo: fx.assignedUserId,
    }, token)
    expect(created.status).toBe(201)
    const actionId = created.body.data?.id
    const before = created.body.data?.statusId

    const forged = await apiPatch(`/actions/${actionId}/status`, {
      toStatusId: statusId,
      toStatusCode: 'complete',
      fromStatusCode: 'not_the_stored_status',
    }, token)
    expect(forged.status).toBe(422)
    const after = await apiGet<{ statusId: number }>(`/actions/${actionId}`, token)
    expect(after.status).toBe(200)
    expect(after.body.data?.statusId).toBe(before)

    const code = `priv_${Date.now()}`
    const privateType = await apiPost<{ id: number }>('/lookups/manage/item-types', {
      code,
      label: 'Private type',
    }, token)
    expect(privateType.status).toBe(201)

    const slug = `type-${Date.now()}`
    const tenant = await apiPost<{ id: number }>('/tenants', {
      name: 'Type Tenant',
      slug,
    }, token)
    expect(tenant.status).toBe(201)
    const tenantId = tenant.body.data?.id
    const email = `type-${Date.now()}@example.com`
    const password = 'guard-password-123'
    const user = await apiPost<{ userId: number }>('/users', {
      email,
      firstName: 'Type',
      lastName: 'User',
      password,
      roleCode: 'contributor',
      tenantId,
    }, token)
    expect(user.status).toBe(201)
    const login = await apiPost<{ token: string }>('/auth/login', { email, password, tenantId })
    expect(login.status).toBe(200)
    const foreign = await apiPost('/items', {
      title: 'Foreign type item',
      itemTypeId: privateType.body.data?.id,
      statusId: fx.openStatusId,
      assignedTo: user.body.data?.userId,
    }, login.body.data?.token)
    expect(foreign.status).toBe(422)
  })

  it('rejects a tenant admin changing a super admin', async () => {
    const superToken = await loginAsAdmin()
    const me = await apiGet<{ sub: number }>('/auth/me', superToken)
    expect(me.status).toBe(200)
    const superId = me.body.data?.sub

    const email = `guard-peer-${Date.now()}@example.com`
    const password = 'guard-password-123'
    const created = await apiPost<{ userId: number }>('/users', {
      email,
      firstName: 'Peer',
      lastName: 'Admin',
      password,
      roleCode: 'admin',
    }, superToken)
    expect(created.status).toBe(201)

    const login = await apiPost<{ token: string }>('/auth/login', {
      email,
      password,
      tenantId: TEST_TENANT_ID,
    })
    expect(login.status).toBe(200)
    const adminToken = login.body.data?.token ?? ''

    const demoted = await apiPatch(`/users/${superId}/role`, { roleCode: 'viewer' }, adminToken)
    expect(demoted.status).toBe(403)
    const deactivated = await apiPatch(`/users/${superId}`, { isActive: false }, adminToken)
    expect(deactivated.status).toBe(403)

    const still = await apiGet<{ roleCode: string; isActive: boolean }>(`/users/${superId}`, superToken)
    expect(still.status).toBe(200)
    expect(still.body.data?.roleCode).toBe('super_admin')
    expect(still.body.data?.isActive).not.toBe(false)

    await apiDelete(`/users/${created.body.data?.userId}`, superToken)
  })

  it('persists waste type on patch', async () => {
    const token = await loginAsAdmin()
    const fx = await getFixtures()
    const types = await apiGet<Array<{ id: number }>>('/lookups/waste-types', token)
    const typeIds = (types.body.data ?? []).map(row => row.id)
    expect(typeIds.length).toBeGreaterThan(1)
    const created = await apiPost<{ id: number; wasteTypeId: number }>('/waste', {
      wasteTypeId: typeIds[0],
      description: 'Waste type guard observation',
      statusId: fx.openStatusId,
      assignedTo: fx.assignedUserId,
    }, token)
    expect(created.status).toBe(201)
    const nextType = typeIds.find(id => id !== created.body.data?.wasteTypeId) ?? typeIds[1]
    const patched = await apiPatchVersioned<{ wasteTypeId: number }>(`/waste/${created.body.data?.id}`, {
      wasteTypeId: nextType,
    }, token)
    expect(patched.status).toBe(200)
    expect(patched.body.data?.wasteTypeId).toBe(nextType)
  })

  it('marks an audit run complete and keeps the last admin', async () => {
    const token = await loginAsAdmin()
    const fx = await getFixtures()
    const pillars = await apiGet<Array<{ id: number }>>('/lookups/s-pillars', token)
    const pillarId = pillars.body.data?.[0]?.id
    const template = await apiPost<{ id: number }>('/audit-checklists/templates', {
      name: `Complete guard ${Date.now()}`,
    }, token)
    expect(template.status).toBe(201)
    const templateId = template.body.data?.id
    const withItem = await apiPatch(`/audit-checklists/templates/${templateId}`, {
      items: [{ sPillarId: pillarId, question: 'Is the area sorted?', maxScore: 5 }],
    }, token)
    expect(withItem.status).toBe(200)
    const loaded = await apiGet<{ items: Array<{ id: number }> }>(`/audit-checklists/templates/${templateId}`, token)
    const templateItemId = loaded.body.data?.items?.[0]?.id

    const statuses = await apiGet<Array<{ id: number; code: string }>>('/lookups/statuses?entityType=audit_run', token)
    const completeId = (statuses.body.data ?? []).find(row => row.code === 'complete')?.id
    const run = await apiPost<{ id: number }>('/audit-checklists/runs', {
      templateId,
      statusId: fx.auditRunStatusId,
      assignedTo: fx.assignedUserId,
    }, token)
    expect(run.status).toBe(201)
    const scored = await apiPatch<{ statusId: number }>(`/audit-checklists/runs/${run.body.data?.id}/score`, {
      scores: [{ templateItemId, score: 4 }],
      markComplete: true,
    }, token)
    expect(scored.status).toBe(200)
    expect(scored.body.data?.statusId).toBe(completeId)

    const slug = `last-admin-${Date.now()}`
    const tenant = await apiPost<{ id: number }>('/tenants', { name: 'Last Admin', slug }, token)
    expect(tenant.status).toBe(201)
    const tenantId = tenant.body.data?.id
    const email = `last-admin-${Date.now()}@example.com`
    const password = 'guard-password-123'
    const admin = await apiPost<{ userId: number }>('/users', {
      email,
      firstName: 'Only',
      lastName: 'Admin',
      password,
      roleCode: 'admin',
      tenantId,
    }, token)
    expect(admin.status).toBe(201)
    const login = await apiPost<{ token: string }>('/auth/login', { email, password, tenantId })
    expect(login.status).toBe(200)
    const userId = admin.body.data?.userId
    const suspended = await apiPatch(`/users/${userId}`, { isActive: false }, login.body.data?.token)
    expect(suspended.status).toBe(422)
    const still = await apiGet<{ isActive: boolean }>(`/users/${userId}`, token)
    expect(still.status).toBe(200)
    expect(still.body.data?.isActive).not.toBe(false)
  })

  it('GET /actions?overdue=true returns a list', async () => {
    const token = await loginAsAdmin()
    const { status, body } = await apiGet('/actions?overdue=true', token)
    expect(status).toBe(200)
    expect(body.success).toBe(true)
    expect(Array.isArray(body.data)).toBe(true)
  })

  it('GET /actions?search= returns the matching title and omits a different title', async () => {
    const token = await loginAsAdmin()
    const fx = await getFixtures()
    const item = await apiPost<{ id: number }>('/items', {
      title: `Search parent ${Date.now()}`,
      itemTypeId: fx.defaultItemTypeId,
      statusId: fx.openStatusId,
      assignedTo: fx.assignedUserId,
    }, token)
    expect(item.status).toBe(201)
    const stamp = Date.now()
    const matchTitle = `Needle action ${stamp}`
    const otherTitle = `Haystack action ${stamp}`
    const match = await apiPost('/actions', {
      itemId: item.body.data?.id,
      title: matchTitle,
      statusId: fx.actionStatusId,
      assignedTo: fx.assignedUserId,
    }, token)
    const other = await apiPost('/actions', {
      itemId: item.body.data?.id,
      title: otherTitle,
      statusId: fx.actionStatusId,
      assignedTo: fx.assignedUserId,
    }, token)
    expect(match.status).toBe(201)
    expect(other.status).toBe(201)
    const list = await apiGet<Array<{ title: string }>>(
      `/actions?search=${encodeURIComponent(matchTitle)}`,
      token,
    )
    expect(list.status).toBe(200)
    const titles = (list.body.data ?? []).map(row => row.title)
    expect(titles).toContain(matchTitle)
    expect(titles).not.toContain(otherTitle)
  })

  it('rejects an audit photoUrl outside this tenant uploads path', async () => {
    const token = await loginAsAdmin()
    const fx = await getFixtures()
    const pillars = await apiGet<Array<{ id: number }>>('/lookups/s-pillars', token)
    expect(pillars.status).toBe(200)
    const pillarId = pillars.body.data?.[0]?.id
    const template = await apiPost<{ id: number }>('/audit-checklists/templates', {
      name: `Photo guard ${Date.now()}`,
    }, token)
    expect(template.status).toBe(201)
    const templateId = template.body.data?.id
    const items = await apiPatch(`/audit-checklists/templates/${templateId}`, {
      items: [{ sPillarId: pillarId, question: 'Is the aisle clear?', maxScore: 5 }],
    }, token)
    expect(items.status).toBe(200)
    const run = await apiPost<{ id: number }>('/audit-checklists/runs', {
      templateId,
      statusId: fx.auditRunStatusId,
      assignedTo: fx.assignedUserId,
    }, token)
    expect(run.status).toBe(201)
    const detail = await apiGet<{ items: Array<{ templateItemId: number }> }>(`/audit-checklists/runs/${run.body.data?.id}`, token)
    expect(detail.status).toBe(200)
    const templateItemId = detail.body.data?.items?.[0]?.templateItemId
    const scored = await apiPatch(`/audit-checklists/runs/${run.body.data?.id}/score`, {
      scores: [{ templateItemId, score: 1, photoUrl: 'https://evil.example/a.jpg' }],
    }, token)
    expect(scored.status).toBe(422)
  })

  it('lets a contributor rename themselves', async () => {
    const token = await loginAsAdmin()
    const email = `self-name-${Date.now()}@example.com`
    const password = 'guard-password-123'
    const created = await apiPost<{ userId: number }>('/users', {
      email,
      firstName: 'Before',
      lastName: 'Name',
      password,
      roleCode: 'contributor',
    }, token)
    expect(created.status).toBe(201)
    const userId = created.body.data?.userId
    const login = await apiPost<{ token: string }>('/auth/login', { email, password, tenantId: TEST_TENANT_ID })
    expect(login.status).toBe(200)
    const renamed = await apiPatch(`/users/${userId}`, { firstName: 'After' }, login.body.data?.token)
    expect(renamed.status).toBe(200)
    const row = await apiGet<{ firstName: string }>(`/users/${userId}`, token)
    expect(row.status).toBe(200)
    expect(row.body.data?.firstName).toBe('After')
  })

  it('lets an archived email be used again', async () => {
    const token = await loginAsAdmin()
    const email = `reuse-${Date.now()}@example.com`
    const created = await apiPost<{ userId: number }>('/users', {
      email,
      firstName: 'Reuse',
      lastName: 'Me',
      password: 'guard-password-123',
      roleCode: 'contributor',
    }, token)
    expect(created.status).toBe(201)
    const archived = await apiDelete(`/users/${created.body.data?.userId}`, token)
    expect(archived.status).toBe(200)
    const again = await apiPost('/users', {
      email,
      firstName: 'Reuse',
      lastName: 'Again',
      password: 'guard-password-123',
      roleCode: 'contributor',
    }, token)
    expect(again.status).toBe(201)
  })

  it('refuses to move the last admin out of a tenant', async () => {
    const token = await loginAsAdmin()
    const slug = `last-admin-${Date.now()}`
    const tenant = await apiPost<{ id: number }>('/tenants', { name: slug, slug }, token)
    expect(tenant.status).toBe(201)
    const created = await apiPost<{ userId: number }>('/users', {
      email: `${slug}@example.com`,
      firstName: 'Only',
      lastName: 'Admin',
      password: 'guard-password-123',
      roleCode: 'admin',
      tenantId: tenant.body.data?.id,
    }, token)
    expect(created.status).toBe(201)
    const moved = await apiPatch(`/users/${created.body.data?.userId}/tenant`, { tenantId: TEST_TENANT_ID }, token)
    expect(moved.status).toBe(422)
  })

  it('lets two tenants share a lookup code and rejects a repeat in one tenant', async () => {
    const token = await loginAsAdmin()
    const code = `safety${Date.now()}`
    const first = await apiPost('/lookups/manage/item-types', { code, label: 'Safety' }, token)
    expect(first.status).toBe(201)
    const slug = `codes-${Date.now()}`
    const tenant = await apiPost<{ id: number }>('/tenants', { name: slug, slug }, token)
    expect(tenant.status).toBe(201)
    const email = `${slug}@example.com`
    const password = 'guard-password-123'
    const user = await apiPost('/users', {
      email,
      firstName: 'Other',
      lastName: 'Admin',
      password,
      roleCode: 'admin',
      tenantId: tenant.body.data?.id,
    }, token)
    expect(user.status).toBe(201)
    const login = await apiPost<{ token: string }>('/auth/login', {
      email,
      password,
      tenantId: tenant.body.data?.id,
    })
    expect(login.status).toBe(200)
    const shared = await apiPost('/lookups/manage/item-types', { code, label: 'Safety' }, login.body.data?.token)
    expect(shared.status).toBe(201)
    const repeat = await apiPost('/lookups/manage/item-types', { code, label: 'Safety again' }, login.body.data?.token)
    expect(repeat.status).toBe(409)
  })

  it('rejects a bad due date, waste type, and priority', async () => {
    const token = await loginAsAdmin()
    const fx = await getFixtures()
    const badDate = await apiPost('/items', {
      title: `Bad date ${Date.now()}`,
      itemTypeId: fx.defaultItemTypeId,
      statusId: fx.openStatusId,
      assignedTo: fx.assignedUserId,
      dueDate: 'not-a-date',
    }, token)
    expect(badDate.status).toBe(422)

    const dated = await apiPost<{ dueDate: string }>('/items', {
      title: `Noon date ${Date.now()}`,
      itemTypeId: fx.defaultItemTypeId,
      statusId: fx.openStatusId,
      assignedTo: fx.assignedUserId,
      dueDate: '2026-06-15',
    }, token)
    expect(dated.status).toBe(201)
    expect(String(dated.body.data?.dueDate)).toContain('2026-06-15')
    expect(String(dated.body.data?.dueDate)).toContain('12:00:00')

    const badWaste = await apiPost('/waste', {
      wasteTypeId: 999999,
      description: 'bad type',
      statusId: fx.openStatusId,
      assignedTo: fx.assignedUserId,
    }, token)
    expect(badWaste.status).toBe(422)

    const item = await apiPost<{ id: number }>('/items', {
      title: `Priority host ${Date.now()}`,
      itemTypeId: fx.defaultItemTypeId,
      statusId: fx.openStatusId,
      assignedTo: fx.assignedUserId,
    }, token)
    expect(item.status).toBe(201)
    const badPriority = await apiPost('/actions', {
      itemId: item.body.data?.id,
      title: 'bad priority',
      statusId: fx.actionStatusId,
      assignedTo: fx.assignedUserId,
      priorityId: 999999,
    }, token)
    expect(badPriority.status).toBe(422)
  })
})
