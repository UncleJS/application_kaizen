import { Elysia, t } from 'elysia'
import { db } from '../lib/db'
import { writeAudit, buildDiff } from '../lib/audit'
import { authGuard } from '../middleware/auth'
import { tenants, users, tenantUsers } from '@kaizen/db'
import { eq, and, desc, count, isNull } from 'drizzle-orm'
import { AUDIT_ACTION, ENTITY_TYPE, ROLE } from '@kaizen/shared'

// ─── Super-admin guard ────────────────────────────────────────────────────────
function assertSuperAdmin(user: { isSuperAdmin?: boolean; roleCode: string }, set: { status?: number | string }) {
  if (!user.isSuperAdmin && user.roleCode !== ROLE.SUPER_ADMIN) {
    set.status = 403
    return { success: false, error: { code: 'FORBIDDEN', message: 'Super-admin required' } }
  }
}

// ─── Public routes (no auth) ──────────────────────────────────────────────────
export const publicTenantRoutes = new Elysia({ prefix: '/tenants' })

  // GET /tenants/public — list active tenants for login dropdown
  .get('/public', async () => {
    const rows = await db
      .select({ id: tenants.id, name: tenants.name, slug: tenants.slug })
      .from(tenants)
      .where(and(eq(tenants.isActive, true), isNull(tenants.archivedAt)))
      .orderBy(tenants.name)
    return { success: true, data: rows }
  }, {
    detail: { tags: ['tenants'], summary: 'List active tenants for login dropdown (public)' },
  })

  // GET /tenants/by-slug/:slug — resolve tenant slug before login
  .get('/by-slug/:slug', async ({ params, set }) => {
    const [row] = await db
      .select({ id: tenants.id, name: tenants.name, logoUrl: tenants.logoUrl })
      .from(tenants)
      .where(and(eq(tenants.slug, params.slug), eq(tenants.isActive, true), isNull(tenants.archivedAt)))
      .limit(1)

    if (!row) {
      set.status = 404
      return { success: false, error: { code: 'NOT_FOUND', message: 'Workspace not found' } }
    }

    return { success: true, data: row }
  }, {
    params: t.Object({ slug: t.String() }),
    detail: { tags: ['tenants'], summary: 'Resolve tenant by slug (public — used at login)' },
  })

// ─── Authenticated tenant routes ──────────────────────────────────────────────
export const tenantRoutes = new Elysia()
  .group('/tenants', (app) => app
  .use(authGuard)

  // ─── GET /tenants — list all tenants (super_admin only) ──────────────────────
  .get('/', async ({ user, query, set }) => {
    const guard = assertSuperAdmin(user as any, set)
    if (guard) return guard

    const page     = Math.max(1, query.page     ?? 1)
    const pageSize = Math.min(100, Math.max(1, query.pageSize ?? 25))
    const offset   = (page - 1) * pageSize

    const where = isNull(tenants.archivedAt)
    const [rows, [{ total }]] = await Promise.all([
      db.select().from(tenants).where(where).orderBy(tenants.name).limit(pageSize).offset(offset),
      db.select({ total: count() }).from(tenants).where(where),
    ])

    return {
      success: true,
      data: rows,
      pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) },
    }
  }, {
    query: t.Object({
      page:     t.Optional(t.Numeric()),
      pageSize: t.Optional(t.Numeric()),
    }),
    detail: { tags: ['tenants'], summary: 'List all tenants (super_admin only)' },
  })

  // ─── GET /tenants/:id ─────────────────────────────────────────────────────────
  .get('/:id', async ({ user, params, set }) => {
    const guard = assertSuperAdmin(user as any, set)
    if (guard) return guard

    const [row] = await db
      .select()
      .from(tenants)
      .where(eq(tenants.id, params.id))
      .limit(1)

    if (!row) {
      set.status = 404
      return { success: false, error: { code: 'NOT_FOUND', message: 'Tenant not found' } }
    }

    return { success: true, data: row }
  }, {
    params: t.Object({ id: t.Numeric() }),
    detail: { tags: ['tenants'], summary: 'Get tenant by ID (super_admin only)' },
  })

  // ─── POST /tenants — provision new tenant (super_admin only) ─────────────────
  .post('/', async ({ user, body, set }) => {
    const guard = assertSuperAdmin(user as any, set)
    if (guard) return guard

    // Check slug uniqueness
    const [existing] = await db
      .select({ id: tenants.id })
      .from(tenants)
      .where(eq(tenants.slug, body.slug))
      .limit(1)

    if (existing) {
      set.status = 409
      return { success: false, error: { code: 'CONFLICT', message: `Slug '${body.slug}' already in use` } }
    }

    const [_tenRes] = await db.insert(tenants).values({
      name:    body.name,
      slug:    body.slug,
      logoUrl: body.logoUrl,
    }).execute() as any

    const id = (_tenRes as any).insertId

    await writeAudit({
      tenantId:   id,
      entityType: ENTITY_TYPE.TENANT,
      entityId:   id,
      action:     AUDIT_ACTION.INSERT,
      actorId:    user.sub,
    })

    const [created] = await db.select().from(tenants).where(eq(tenants.id, id)).limit(1)
    set.status = 201
    return { success: true, data: created }
  }, {
    body: t.Object({
      name:    t.String({ minLength: 2 }),
      slug:    t.String({ minLength: 2, pattern: '^[a-z0-9-]+$' }),
      logoUrl: t.Optional(t.String()),
    }),
    detail: { tags: ['tenants'], summary: 'Provision a new tenant (super_admin only)' },
  })

  // ─── PATCH /tenants/:id ───────────────────────────────────────────────────────
  .patch('/:id', async ({ user, params, body, set }) => {
    const guard = assertSuperAdmin(user as any, set)
    if (guard) return guard

    const [existing] = await db
      .select()
      .from(tenants)
      .where(eq(tenants.id, params.id))
      .limit(1)

    if (!existing) {
      set.status = 404
      return { success: false, error: { code: 'NOT_FOUND', message: 'Tenant not found' } }
    }

    const updates: Record<string, unknown> = {}
    if (body.name     !== undefined) updates.name     = body.name
    if (body.logoUrl  !== undefined) updates.logoUrl  = body.logoUrl
    if (body.isActive !== undefined) updates.isActive = body.isActive

    await db.update(tenants).set(updates as any).where(eq(tenants.id, params.id))

    const diff = buildDiff(existing as any, updates)
    await writeAudit({
      tenantId:   params.id,
      entityType: ENTITY_TYPE.TENANT,
      entityId:   params.id,
      action:     AUDIT_ACTION.UPDATE,
      actorId:    user.sub,
      diff,
    })

    const [updated] = await db.select().from(tenants).where(eq(tenants.id, params.id)).limit(1)
    return { success: true, data: updated }
  }, {
    params: t.Object({ id: t.Numeric() }),
    body: t.Partial(t.Object({
      name:     t.String(),
      logoUrl:  t.String(),
      isActive: t.Boolean(),
    })),
    detail: { tags: ['tenants'], summary: 'Update tenant details (super_admin only)' },
  })

  // ─── DELETE /tenants/:id — soft archive ──────────────────────────────────────
  .delete('/:id', async ({ user, params, set }) => {
    const guard = assertSuperAdmin(user as any, set)
    if (guard) return guard

    const [existing] = await db
      .select()
      .from(tenants)
      .where(eq(tenants.id, params.id))
      .limit(1)

    if (!existing) {
      set.status = 404
      return { success: false, error: { code: 'NOT_FOUND', message: 'Tenant not found' } }
    }

    if (existing.archivedAt) return { success: true, data: { message: 'Already archived' } }

    await db.update(tenants)
      .set({ archivedAt: new Date(), archivedBy: user.sub })
      .where(eq(tenants.id, params.id))

    await writeAudit({
      tenantId:   params.id,
      entityType: ENTITY_TYPE.TENANT,
      entityId:   params.id,
      action:     AUDIT_ACTION.DELETE,
      actorId:    user.sub,
    })

    return { success: true, data: { message: 'Tenant archived' } }
  }, {
    params: t.Object({ id: t.Numeric() }),
    detail: { tags: ['tenants'], summary: 'Archive tenant (super_admin only — soft delete)' },
  })

  // ─── GET /tenants/:id/users — list members of a tenant ───────────────────────
  .get('/:id/users', async ({ user, params, set }) => {
    const guard = assertSuperAdmin(user as any, set)
    if (guard) return guard

    const members = await db
      .select({
        id:        tenantUsers.id,
        userId:    tenantUsers.userId,
        roleId:    tenantUsers.roleId,
        isActive:  tenantUsers.isActive,
        createdAt: tenantUsers.createdAt,
        email:     users.email,
        firstName: users.firstName,
        lastName:  users.lastName,
      })
      .from(tenantUsers)
      .innerJoin(users, eq(users.id, tenantUsers.userId))
      .where(and(
        eq(tenantUsers.tenantId, params.id),
        isNull(tenantUsers.archivedAt),
      ))
      .orderBy(users.lastName, users.firstName)

    return { success: true, data: members }
  }, {
    params: t.Object({ id: t.Numeric() }),
    detail: { tags: ['tenants'], summary: 'List users in a tenant (super_admin only)' },
  })

  // ─── POST /tenants/:id/users — add user to tenant ────────────────────────────
  .post('/:id/users', async ({ user, params, body, set }) => {
    const guard = assertSuperAdmin(user as any, set)
    if (guard) return guard

    // Check user exists
    const [targetUser] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.id, body.userId))
      .limit(1)

    if (!targetUser) {
      set.status = 404
      return { success: false, error: { code: 'NOT_FOUND', message: 'User not found' } }
    }

    // Check not already a member
    const [existing] = await db
      .select({ id: tenantUsers.id })
      .from(tenantUsers)
      .where(and(eq(tenantUsers.tenantId, params.id), eq(tenantUsers.userId, body.userId)))
      .limit(1)

    if (existing) {
      set.status = 409
      return { success: false, error: { code: 'CONFLICT', message: 'User already a member of this tenant' } }
    }

    await db.insert(tenantUsers).values({
      tenantId: params.id,
      userId:   body.userId,
      roleId:   body.roleId,
    })

    return { success: true, data: { message: 'User added to tenant' } }
  }, {
    params: t.Object({ id: t.Numeric() }),
    body: t.Object({
      userId: t.Number(),
      roleId: t.Number(),
    }),
    detail: { tags: ['tenants'], summary: 'Add a user to a tenant (super_admin only)' },
  })
  )
