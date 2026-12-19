import { Elysia, t } from 'elysia'
import { db, insertAndGetId, withTransaction } from '../lib/db'
import { writeAudit, buildDiff } from '../lib/audit'
import { emptyUpdate, hasUpdateFields } from '../lib/concurrency'
import { authGuard, requireRole, requireTenant } from '../middleware/auth'
import { processAreas, teams, tenants } from '@kaizen/db'
import { eq, and, isNull, asc } from 'drizzle-orm'
import { AUDIT_ACTION, ENTITY_TYPE, ERROR_CODE, ROLE } from '@kaizen/shared'
import { isActiveTenantMember, isTenantArea } from '../lib/tenant-validation'

/**
 * True when making `parentId` the parent of `areaId` would create a loop,
 * i.e. areaId already appears on parentId's ancestor chain.
 */
async function createsParentCycle(areaId: number, parentId: number): Promise<boolean> {
  const seen = new Set<number>()
  let current: number | null = parentId
  while (current !== null) {
    if (current === areaId) return true
    if (seen.has(current)) return true   // existing loop: refuse rather than spin
    seen.add(current)
    const [row] = await db
      .select({ parentId: processAreas.parentId })
      .from(processAreas)
      .where(eq(processAreas.id, current))
      .limit(1)
    current = row?.parentId ?? null
  }
  return false
}

function seesAllTenants(user: { roleCode: string; isSuperAdmin: boolean }): boolean {
  return user.roleCode === ROLE.SUPER_ADMIN || user.isSuperAdmin
}

export const areasTeamsRoutes = new Elysia()
  .use(authGuard)

  // ─── Process Areas ────────────────────────────────────────────────────────────

  // GET /areas
  .get('/areas', async ({ user }) => {
    const isSuperAdmin = user.isSuperAdmin
    const data = await db
      .select({
        id:          processAreas.id,
        tenantId:    processAreas.tenantId,
        tenantName:  tenants.name,
        name:        processAreas.name,
        description: processAreas.description,
        parentId:    processAreas.parentId,
        isActive:    processAreas.isActive,
        createdAt:   processAreas.createdAt,
        updatedAt:   processAreas.updatedAt,
        archivedAt:  processAreas.archivedAt,
        archivedBy:  processAreas.archivedBy,
      })
      .from(processAreas)
      .leftJoin(tenants, eq(tenants.id, processAreas.tenantId))
      .where(
        isSuperAdmin
          ? isNull(processAreas.archivedAt)
          : and(eq(processAreas.tenantId, user.tenantId), isNull(processAreas.archivedAt))
      )
      .orderBy(asc(processAreas.name))
    return { success: true, data }
  }, { detail: { tags: ['areas'], summary: 'List all areas for tenant (including inactive)' } })

  // POST /areas
  .post('/areas', async ({ user, body, set }) => {
    requireRole(user, ROLE.ADMIN)

    // Super admins may create in any tenant; regular admins always use their JWT tenant
    const effectiveTenantId = (user.isSuperAdmin && body.tenantId) ? body.tenantId : user.tenantId

    // For super admin tenant override, verify the target tenant exists
    if (user.isSuperAdmin && body.tenantId && body.tenantId !== user.tenantId) {
      const [tenant] = await db
        .select({ id: tenants.id })
        .from(tenants)
        .where(and(eq(tenants.id, body.tenantId), isNull(tenants.archivedAt)))
        .limit(1)
      if (!tenant) {
        set.status = 422
        return { success: false, error: { code: 'INVALID_TENANT', message: 'Target tenant not found' } }
      }
    }

    if (body.parentId !== undefined && !(await isTenantArea(effectiveTenantId, body.parentId))) {
      set.status = 422
      return { success: false, error: { code: 'INVALID_PARENT_AREA', message: 'Parent area not found in this tenant' } }
    }

    const id = await withTransaction(async () => {
      const id = await insertAndGetId(processAreas, {
        tenantId:    effectiveTenantId,
        name:        body.name,
        description: body.description,
        parentId:    body.parentId,
        isActive:    true,
      })
      await writeAudit({
        tenantId: effectiveTenantId, entityType: ENTITY_TYPE.PROCESS_AREA, entityId: id,
        action: AUDIT_ACTION.INSERT, actorId: user.sub,
      })
      return id
    })
    const [row] = await db.select().from(processAreas).where(eq(processAreas.id, id)).limit(1)
    set.status = 201
    return { success: true, data: row }
  }, {
    body: t.Object({
      name:        t.String({ minLength: 1 }),
      description: t.Optional(t.String()),
      parentId:    t.Optional(t.Number()),
      tenantId:    t.Optional(t.Number()),
    }),
    detail: { tags: ['areas'], summary: 'Create a new process area' },
  })

  // PATCH /areas/:id
  .patch('/areas/:id', async ({ user, params, body, set }) => {
    requireRole(user, ROLE.ADMIN)
    if (!hasUpdateFields(body as Record<string, unknown>, [])) return emptyUpdate(set)
    const [existing] = await db
      .select()
      .from(processAreas)
      .where(seesAllTenants(user)
        ? eq(processAreas.id, params.id)
        : and(eq(processAreas.id, params.id), eq(processAreas.tenantId, user.tenantId)))
      .limit(1)
    if (!existing) { set.status = 404; return { success: false, error: { code: 'NOT_FOUND', message: 'Area not found' } } }

    requireTenant(user, existing.tenantId)

    if (existing.archivedAt) {
      set.status = 409
      return { success: false, error: { code: 'ARCHIVED', message: 'Cannot update an archived area' } }
    }

    if (body.parentId !== undefined && body.parentId !== null) {
      if (body.parentId === params.id || !(await isTenantArea(existing.tenantId, body.parentId))) {
        set.status = 422
        return { success: false, error: { code: 'INVALID_PARENT_AREA', message: 'Parent area not found in this tenant' } }
      }
      if (await createsParentCycle(params.id, body.parentId)) {
        set.status = 422
        return {
          success: false,
          error: { code: ERROR_CODE.PARENT_CYCLE, message: 'An area cannot be placed under one of its own sub-areas' },
        }
      }
    }

    const updates: Record<string, unknown> = {}
    if (body.name        !== undefined) updates.name        = body.name
    if (body.description !== undefined) updates.description = body.description
    if (body.parentId    !== undefined) updates.parentId    = body.parentId
    if (body.isActive    !== undefined) updates.isActive    = body.isActive
    await withTransaction(async () => {
      await db.update(processAreas).set(updates as any).where(eq(processAreas.id, params.id))
      await writeAudit({
        tenantId: existing.tenantId, entityType: ENTITY_TYPE.PROCESS_AREA, entityId: params.id,
        action: AUDIT_ACTION.UPDATE, actorId: user.sub, diff: buildDiff(existing as any, updates),
      })
    })
    const [row] = await db.select().from(processAreas).where(eq(processAreas.id, params.id)).limit(1)
    return { success: true, data: row }
  }, {
    params: t.Object({ id: t.Numeric() }),
    body: t.Partial(t.Object({
      name:        t.String(),
      description: t.String(),
      // null clears it
      parentId:    t.Nullable(t.Number()),
      isActive:    t.Boolean(),
    })),
    detail: { tags: ['areas'], summary: 'Update a process area' },
  })

  // DELETE /areas/:id — soft archive
  .delete('/areas/:id', async ({ user, params, set }) => {
    requireRole(user, ROLE.ADMIN)
    const [existing] = await db
      .select()
      .from(processAreas)
      .where(seesAllTenants(user)
        ? eq(processAreas.id, params.id)
        : and(eq(processAreas.id, params.id), eq(processAreas.tenantId, user.tenantId)))
      .limit(1)
    if (!existing) { set.status = 404; return { success: false, error: { code: 'NOT_FOUND', message: 'Area not found' } } }

    requireTenant(user, existing.tenantId)

    if (existing.archivedAt) return { success: true, data: { message: 'Already archived' } }
    await withTransaction(async () => {
      await db.update(processAreas).set({ archivedAt: new Date(), archivedBy: user.sub }).where(eq(processAreas.id, params.id))
      await writeAudit({
        tenantId: existing.tenantId, entityType: ENTITY_TYPE.PROCESS_AREA, entityId: params.id,
        action: AUDIT_ACTION.DELETE, actorId: user.sub,
      })
    })
    return { success: true, data: { message: 'Area archived' } }
  }, {
    params: t.Object({ id: t.Numeric() }),
    detail: { tags: ['areas'], summary: 'Archive a process area (soft delete)' },
  })

  // ─── Teams ────────────────────────────────────────────────────────────────────

  // GET /teams
  .get('/teams', async ({ user }) => {
    const isSuperAdmin = user.isSuperAdmin
    const data = await db
      .select({
        id:          teams.id,
        tenantId:    teams.tenantId,
        tenantName:  tenants.name,
        name:        teams.name,
        description: teams.description,
        leaderId:    teams.leaderId,
        isActive:    teams.isActive,
        createdAt:   teams.createdAt,
        updatedAt:   teams.updatedAt,
        archivedAt:  teams.archivedAt,
        archivedBy:  teams.archivedBy,
      })
      .from(teams)
      .leftJoin(tenants, eq(tenants.id, teams.tenantId))
      .where(
        isSuperAdmin
          ? isNull(teams.archivedAt)
          : and(eq(teams.tenantId, user.tenantId), isNull(teams.archivedAt))
      )
      .orderBy(asc(teams.name))
    return { success: true, data }
  }, { detail: { tags: ['teams'], summary: 'List all teams for tenant (including inactive)' } })

  // POST /teams
  .post('/teams', async ({ user, body, set }) => {
    requireRole(user, ROLE.ADMIN)

    // Super admins may create in any tenant; regular admins always use their JWT tenant
    const effectiveTenantId = (user.isSuperAdmin && body.tenantId) ? body.tenantId : user.tenantId

    // For super admin tenant override, verify the target tenant exists
    if (user.isSuperAdmin && body.tenantId && body.tenantId !== user.tenantId) {
      const [tenant] = await db
        .select({ id: tenants.id })
        .from(tenants)
        .where(and(eq(tenants.id, body.tenantId), isNull(tenants.archivedAt)))
        .limit(1)
      if (!tenant) {
        set.status = 422
        return { success: false, error: { code: 'INVALID_TENANT', message: 'Target tenant not found' } }
      }
    }

    if (body.leaderId !== undefined && !(await isActiveTenantMember(effectiveTenantId, body.leaderId))) {
      set.status = 422
      return { success: false, error: { code: 'INVALID_LEADER', message: 'Team leader is not an active member of this tenant' } }
    }

    const id = await withTransaction(async () => {
      const id = await insertAndGetId(teams, {
        tenantId:    effectiveTenantId,
        name:        body.name,
        description: body.description,
        leaderId:    body.leaderId,
        isActive:    true,
      })
      await writeAudit({
        tenantId: effectiveTenantId, entityType: ENTITY_TYPE.TEAM, entityId: id,
        action: AUDIT_ACTION.INSERT, actorId: user.sub,
      })
      return id
    })
    const [row] = await db.select().from(teams).where(eq(teams.id, id)).limit(1)
    set.status = 201
    return { success: true, data: row }
  }, {
    body: t.Object({
      name:        t.String({ minLength: 1 }),
      description: t.Optional(t.String()),
      leaderId:    t.Optional(t.Number()),
      tenantId:    t.Optional(t.Number()),
    }),
    detail: { tags: ['teams'], summary: 'Create a new team' },
  })

  // PATCH /teams/:id
  .patch('/teams/:id', async ({ user, params, body, set }) => {
    requireRole(user, ROLE.ADMIN)
    if (!hasUpdateFields(body as Record<string, unknown>, [])) return emptyUpdate(set)
    const [existing] = await db
      .select()
      .from(teams)
      .where(seesAllTenants(user)
        ? eq(teams.id, params.id)
        : and(eq(teams.id, params.id), eq(teams.tenantId, user.tenantId)))
      .limit(1)
    if (!existing) { set.status = 404; return { success: false, error: { code: 'NOT_FOUND', message: 'Team not found' } } }

    requireTenant(user, existing.tenantId)

    if (existing.archivedAt) {
      set.status = 409
      return { success: false, error: { code: 'ARCHIVED', message: 'Cannot update an archived team' } }
    }

    if (body.leaderId !== undefined && body.leaderId !== null && !(await isActiveTenantMember(existing.tenantId, body.leaderId))) {
      set.status = 422
      return { success: false, error: { code: 'INVALID_LEADER', message: 'Team leader is not an active member of this tenant' } }
    }

    const updates: Record<string, unknown> = {}
    if (body.name        !== undefined) updates.name        = body.name
    if (body.description !== undefined) updates.description = body.description
    if (body.leaderId    !== undefined) updates.leaderId    = body.leaderId
    if (body.isActive    !== undefined) updates.isActive    = body.isActive
    await withTransaction(async () => {
      await db.update(teams).set(updates as any).where(eq(teams.id, params.id))
      await writeAudit({
        tenantId: existing.tenantId, entityType: ENTITY_TYPE.TEAM, entityId: params.id,
        action: AUDIT_ACTION.UPDATE, actorId: user.sub, diff: buildDiff(existing as any, updates),
      })
    })
    const [row] = await db.select().from(teams).where(eq(teams.id, params.id)).limit(1)
    return { success: true, data: row }
  }, {
    params: t.Object({ id: t.Numeric() }),
    body: t.Partial(t.Object({
      name:        t.String(),
      description: t.String(),
      // null clears it
      leaderId:    t.Nullable(t.Number()),
      isActive:    t.Boolean(),
    })),
    detail: { tags: ['teams'], summary: 'Update a team' },
  })

  // DELETE /teams/:id — soft archive
  .delete('/teams/:id', async ({ user, params, set }) => {
    requireRole(user, ROLE.ADMIN)
    const [existing] = await db
      .select()
      .from(teams)
      .where(seesAllTenants(user)
        ? eq(teams.id, params.id)
        : and(eq(teams.id, params.id), eq(teams.tenantId, user.tenantId)))
      .limit(1)
    if (!existing) { set.status = 404; return { success: false, error: { code: 'NOT_FOUND', message: 'Team not found' } } }

    requireTenant(user, existing.tenantId)

    if (existing.archivedAt) return { success: true, data: { message: 'Already archived' } }
    await withTransaction(async () => {
      await db.update(teams).set({ archivedAt: new Date(), archivedBy: user.sub }).where(eq(teams.id, params.id))
      await writeAudit({
        tenantId: existing.tenantId, entityType: ENTITY_TYPE.TEAM, entityId: params.id,
        action: AUDIT_ACTION.DELETE, actorId: user.sub,
      })
    })
    return { success: true, data: { message: 'Team archived' } }
  }, {
    params: t.Object({ id: t.Numeric() }),
    detail: { tags: ['teams'], summary: 'Archive a team (soft delete)' },
  })
