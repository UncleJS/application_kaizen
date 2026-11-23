import { Elysia, t } from 'elysia'
import { db, insertAndGetId, withTransaction } from '../lib/db'
import { writeAudit, buildDiff } from '../lib/audit'
import { authGuard, requireRole, assignRoleError, higherRankError, roleRank } from '../middleware/auth'
import { users, lkpRole, tenants } from '@kaizen/db'
import { pageInfo, pageQuery, readPage } from '../lib/pagination'
import { eq, and, isNull, ne, sql, count, inArray } from 'drizzle-orm'
import { ROLE, AUDIT_ACTION, ENTITY_TYPE } from '@kaizen/shared'

// ─── Shared column selection ───────────────────────────────────────────────────
const userCols = {
  id:          users.id,
  email:       users.email,
  firstName:   users.firstName,
  lastName:    users.lastName,
  isSuperAdmin: users.isSuperAdmin,
  isActive:    users.isActive,
  lastLoginAt: users.lastLoginAt,
  createdAt:   users.createdAt,
  roleCode:    lkpRole.code,
  roleLabel:   lkpRole.label,
  roleId:      users.roleId,
  tenantId:    users.tenantId,
  tenantName:  tenants.name,
}

async function isLastActiveAdmin(
  tenantId: number,
  userId: number,
  roleCode: string,
  isActive: boolean,
): Promise<boolean> {
  if (!isActive || roleRank(roleCode) < roleRank(ROLE.ADMIN)) return false
  const [row] = await db
    .select({ total: count() })
    .from(users)
    .innerJoin(lkpRole, eq(lkpRole.id, users.roleId))
    .where(and(
      eq(users.tenantId, tenantId),
      ne(users.id, userId),
      eq(users.isActive, true),
      isNull(users.archivedAt),
      inArray(lkpRole.code, [ROLE.ADMIN, ROLE.SUPER_ADMIN]),
    ))
  return Number(row?.total ?? 0) === 0
}

const lastAdminError = {
  success: false as const,
  error: { code: 'LAST_ADMIN', message: 'Cannot remove the last admin in this tenant' },
}

class RouteError extends Error {
  constructor(
    readonly status: number,
    readonly body: { success: false; error: { code: string; message: string } },
  ) {
    super(body.error.message)
  }
}

function isDuplicateKey(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false
  const row = err as { errno?: number; code?: string; cause?: unknown }
  if (row.errno === 1062 || row.code === 'ER_DUP_ENTRY') return true
  return isDuplicateKey(row.cause)
}

function retiredEmail(id: number, email: string): string {
  const next = `a${id}.${email}`
  return next.length <= 255 ? next : next.slice(0, 255)
}

async function lockTenant(tenantId: number): Promise<void> {
  await db.execute(sql`SELECT id FROM tenants WHERE id = ${tenantId} FOR UPDATE`)
}

function reply(set: { status?: number | string }, err: RouteError) {
  set.status = err.status
  return err.body
}

export const userRoutes = new Elysia({ prefix: '/users' })
  .use(authGuard)

  // ─── GET /users — list users ──────────────────────────────────────────────────
  // Admin: own tenant only.
  // Super-admin: all tenants (includes tenantName column).
  .get('/', async ({ user, query }) => {
    requireRole(user, ROLE.ADMIN)

    const isSuperAdmin = user.roleCode === ROLE.SUPER_ADMIN
    const { page, pageSize, offset } = readPage(query)
    const where = isSuperAdmin
      ? isNull(users.archivedAt)
      : and(eq(users.tenantId, user.tenantId), isNull(users.archivedAt))

    const [rows, [{ total }]] = [
      await db
        .select(userCols)
        .from(users)
        .innerJoin(lkpRole,   eq(lkpRole.id,  users.roleId))
        .innerJoin(tenants,   eq(tenants.id,  users.tenantId))
        .where(where)
        .orderBy(users.id)
        .limit(pageSize)
        .offset(offset),
      await db.select({ total: count() }).from(users).where(where),
    ]

    return { success: true, data: rows, pagination: pageInfo(page, pageSize, total) }
  }, {
    query: t.Object(pageQuery),
    detail: { tags: ['users'], summary: 'List users — own tenant (admin+) or all tenants (super_admin), paginated' },
  })

  // ─── POST /users — create a new user in this tenant ──────────────────────────
  // Super-admin may pass tenantId to create the user in a different tenant.
  .post('/', async ({ user, body, set }) => {
    requireRole(user, ROLE.ADMIN)

    const isSuperAdmin = user.roleCode === ROLE.SUPER_ADMIN || user.isSuperAdmin

    // Resolve the target tenant — super_admin may override via body.tenantId
    const targetTenantId = (isSuperAdmin && body.tenantId) ? body.tenantId : user.tenantId

    // If super_admin specified a tenantId, verify that tenant exists and is active
    if (isSuperAdmin && body.tenantId && body.tenantId !== user.tenantId) {
      const [targetTenant] = await db
        .select({ id: tenants.id })
        .from(tenants)
        .where(and(eq(tenants.id, body.tenantId), isNull(tenants.archivedAt)))
        .limit(1)

      if (!targetTenant) {
        set.status = 422
        return { success: false, error: { code: 'INVALID_TENANT', message: 'Target tenant not found or archived' } }
      }
    }

    const [role] = await db
      .select({ id: lkpRole.id })
      .from(lkpRole)
      .where(eq(lkpRole.code, body.roleCode))

    if (!role) {
      set.status = 422
      return { success: false, error: { code: 'INVALID_ROLE', message: `Unknown role: ${body.roleCode}` } }
    }

    const denied = assignRoleError(user.roleCode, body.roleCode)
    if (denied) {
      set.status = 403
      return { success: false, error: { code: 'FORBIDDEN', message: denied } }
    }

    const [existing] = await db
      .select({ id: users.id })
      .from(users)
      .where(and(
        eq(users.email,    body.email.toLowerCase().trim()),
        eq(users.tenantId, targetTenantId),
        isNull(users.archivedAt),
      ))
      .limit(1)

    if (existing) {
      set.status = 409
      return { success: false, error: { code: 'ALREADY_EXISTS', message: 'A user with that email already exists in this workspace' } }
    }

    const passwordHash = await Bun.password.hash(body.password, { algorithm: 'bcrypt', cost: 12 })

    try {
      const newUserId = await withTransaction(async () => {
        const newUserId = await insertAndGetId(users, {
          email:        body.email.toLowerCase().trim(),
          passwordHash,
          firstName:    body.firstName,
          lastName:     body.lastName,
          isSuperAdmin: body.roleCode === ROLE.SUPER_ADMIN,
          isActive:     true,
          tenantId:     targetTenantId,
          roleId:       role.id,
        })

        await writeAudit({
          tenantId:   targetTenantId,
          entityType: ENTITY_TYPE.USER,
          entityId:   newUserId,
          action:     AUDIT_ACTION.INSERT,
          actorId:    user.sub,
        })
        return newUserId
      })

      set.status = 201
      return { success: true, data: { userId: newUserId } }
    } catch (err) {
      if (isDuplicateKey(err)) {
        set.status = 409
        return { success: false, error: { code: 'ALREADY_EXISTS', message: 'A user with that email already exists in this workspace' } }
      }
      throw err
    }
  }, {
    body: t.Object({
      email:     t.String({ format: 'email' }),
      firstName: t.String({ minLength: 1 }),
      lastName:  t.String({ minLength: 1 }),
      password:  t.String({ minLength: 8 }),
      roleCode:  t.String(),
      tenantId:  t.Optional(t.Number({ minimum: 1 })),
    }),
    detail: { tags: ['users'], summary: 'Create a new user in tenant (admin+); super_admin may specify tenantId' },
  })

  // ─── GET /users/:id ───────────────────────────────────────────────────────────
  // Admin: own tenant only.  Super-admin: any tenant.
  .get('/:id', async ({ user, params, set }) => {
    requireRole(user, ROLE.ADMIN)

    const isSuperAdmin = user.roleCode === ROLE.SUPER_ADMIN

    const [row] = await db
      .select(userCols)
      .from(users)
      .innerJoin(lkpRole, eq(lkpRole.id, users.roleId))
      .innerJoin(tenants, eq(tenants.id, users.tenantId))
      .where(
        isSuperAdmin
          ? and(eq(users.id, params.id), isNull(users.archivedAt))
          : and(eq(users.id, params.id), eq(users.tenantId, user.tenantId), isNull(users.archivedAt)),
      )
      .limit(1)

    if (!row) {
      set.status = 404
      return { success: false, error: { code: 'NOT_FOUND', message: 'User not found' } }
    }

    return { success: true, data: row }
  }, {
    params: t.Object({ id: t.Numeric() }),
    detail: { tags: ['users'], summary: 'Get a user — own tenant (admin+) or any tenant (super_admin)' },
  })

  // ─── PATCH /users/:id — update name / active status ──────────────────────────
  .patch('/:id', async ({ user, params, body, set }) => {
    const selfNameOnly = user.sub === params.id
      && body.isActive === undefined
      && (body.firstName !== undefined || body.lastName !== undefined)
    if (!selfNameOnly) requireRole(user, ROLE.ADMIN)

    const isSuperAdmin = user.roleCode === ROLE.SUPER_ADMIN

    const [existing] = await db
      .select({
        id:        users.id,
        firstName: users.firstName,
        lastName:  users.lastName,
        isActive:  users.isActive,
        tenantId:  users.tenantId,
        roleCode:  lkpRole.code,
      })
      .from(users)
      .innerJoin(lkpRole, eq(lkpRole.id, users.roleId))
      .where(
        isSuperAdmin
          ? and(eq(users.id, params.id), isNull(users.archivedAt))
          : and(eq(users.id, params.id), eq(users.tenantId, user.tenantId), isNull(users.archivedAt)),
      )
      .limit(1)

    if (!existing) {
      set.status = 404
      return { success: false, error: { code: 'NOT_FOUND', message: 'User not found' } }
    }

    const blocked = higherRankError(user.roleCode, existing.roleCode)
    if (blocked) {
      set.status = 403
      return { success: false, error: { code: 'FORBIDDEN', message: blocked } }
    }

    const updates: Record<string, unknown> = {}
    if (body.firstName !== undefined) updates.firstName = body.firstName
    if (body.lastName  !== undefined) updates.lastName  = body.lastName
    if (body.isActive  !== undefined) updates.isActive  = body.isActive
    if (body.isActive === false) {
      updates.tokenVersion = sql`${users.tokenVersion} + 1`
    }

    if (Object.keys(updates).length > 0) {
      try {
        await withTransaction(async () => {
          if (body.isActive === false) {
            await lockTenant(existing.tenantId)
            if (await isLastActiveAdmin(existing.tenantId, existing.id, existing.roleCode, existing.isActive)) {
              throw new RouteError(422, lastAdminError)
            }
          }
          await db.update(users)
            .set(updates as any)
            .where(eq(users.id, params.id))

          const diff = buildDiff(
            { firstName: existing.firstName, lastName: existing.lastName, isActive: existing.isActive },
            { firstName: body.firstName, lastName: body.lastName, isActive: body.isActive },
          )
          await writeAudit({
            tenantId:   existing.tenantId,
            entityType: ENTITY_TYPE.USER,
            entityId:   params.id,
            action:     AUDIT_ACTION.UPDATE,
            actorId:    user.sub,
            diff,
          })
        })
      } catch (err) {
        if (err instanceof RouteError) return reply(set, err)
        throw err
      }
    }

    return { success: true, data: { message: 'User updated' } }
  }, {
    params: t.Object({ id: t.Numeric() }),
    body: t.Partial(t.Object({
      firstName: t.String({ minLength: 1 }),
      lastName:  t.String({ minLength: 1 }),
      isActive:  t.Boolean(),
    })),
    detail: { tags: ['users'], summary: 'Update user profile or active status (admin+)' },
  })

  // ─── PATCH /users/:id/role — change role in tenant ───────────────────────────
  .patch('/:id/role', async ({ user, params, body, set }) => {
    requireRole(user, ROLE.ADMIN)

    const isSuperAdmin = user.roleCode === ROLE.SUPER_ADMIN

    const [role] = await db
      .select({ id: lkpRole.id, code: lkpRole.code })
      .from(lkpRole)
      .where(eq(lkpRole.code, body.roleCode))

    if (!role) {
      set.status = 422
      return { success: false, error: { code: 'INVALID_ROLE', message: `Unknown role: ${body.roleCode}` } }
    }

    const denied = assignRoleError(user.roleCode, body.roleCode)
    if (denied) {
      set.status = 403
      return { success: false, error: { code: 'FORBIDDEN', message: denied } }
    }

    const [existing] = await db
      .select({ id: users.id, tenantId: users.tenantId, roleCode: lkpRole.code, isActive: users.isActive })
      .from(users)
      .innerJoin(lkpRole, eq(lkpRole.id, users.roleId))
      .where(
        isSuperAdmin
          ? and(eq(users.id, params.id), isNull(users.archivedAt))
          : and(eq(users.id, params.id), eq(users.tenantId, user.tenantId), isNull(users.archivedAt)),
      )
      .limit(1)

    if (!existing) {
      set.status = 404
      return { success: false, error: { code: 'NOT_FOUND', message: 'User not found' } }
    }

    const blocked = higherRankError(user.roleCode, existing.roleCode)
    if (blocked) {
      set.status = 403
      return { success: false, error: { code: 'FORBIDDEN', message: blocked } }
    }

    try {
      await withTransaction(async () => {
        if (roleRank(body.roleCode) < roleRank(ROLE.ADMIN)) {
          await lockTenant(existing.tenantId)
          if (await isLastActiveAdmin(existing.tenantId, existing.id, existing.roleCode, existing.isActive)) {
            throw new RouteError(422, lastAdminError)
          }
        }
        await db.update(users)
          .set({
            roleId:       role.id,
            isSuperAdmin: body.roleCode === ROLE.SUPER_ADMIN,
            tokenVersion: sql`${users.tokenVersion} + 1`,
          })
          .where(eq(users.id, params.id))

        await writeAudit({
          tenantId:   existing.tenantId,
          entityType: ENTITY_TYPE.USER,
          entityId:   params.id,
          action:     AUDIT_ACTION.UPDATE,
          actorId:    user.sub,
          diff:       buildDiff({ roleCode: existing.roleCode }, { roleCode: body.roleCode }),
        })
      })
    } catch (err) {
      if (err instanceof RouteError) return reply(set, err)
      throw err
    }

    return { success: true, data: { message: 'Role updated' } }
  }, {
    params: t.Object({ id: t.Numeric() }),
    body: t.Object({ roleCode: t.String() }),
    detail: { tags: ['users'], summary: 'Change a user\'s role (admin+ own tenant; super_admin any tenant)' },
  })

  // ─── PATCH /users/:id/tenant — reassign user to a different tenant ────────────
  // Super-admin only.
  // Guards:
  //   • Target tenant must exist and not be archived.
  //   • No active user in the target tenant may already own the same email.
  .patch('/:id/tenant', async ({ user, params, body, set }) => {
    if (!user.isSuperAdmin && user.roleCode !== ROLE.SUPER_ADMIN) {
      set.status = 403
      return { success: false, error: { code: 'FORBIDDEN', message: 'Super-admin required' } }
    }

    // Load the target user (any tenant — super-admin scope)
    const [target] = await db
      .select({
        id:       users.id,
        email:    users.email,
        tenantId: users.tenantId,
        roleCode: lkpRole.code,
        isActive: users.isActive,
      })
      .from(users)
      .innerJoin(lkpRole, eq(lkpRole.id, users.roleId))
      .where(and(eq(users.id, params.id), isNull(users.archivedAt)))
      .limit(1)

    if (!target) {
      set.status = 404
      return { success: false, error: { code: 'NOT_FOUND', message: 'User not found' } }
    }

    if (target.tenantId === body.tenantId) {
      return { success: true, data: { message: 'User is already in that tenant' } }
    }

    // Validate target tenant exists and is not archived
    const [targetTenant] = await db
      .select({ id: tenants.id, name: tenants.name })
      .from(tenants)
      .where(and(eq(tenants.id, body.tenantId), isNull(tenants.archivedAt)))
      .limit(1)

    if (!targetTenant) {
      set.status = 422
      return { success: false, error: { code: 'INVALID_TENANT', message: 'Target tenant not found or archived' } }
    }

    // Guard: email must be unique within the target tenant
    const [emailConflict] = await db
      .select({ id: users.id })
      .from(users)
      .where(and(
        eq(users.email,    target.email),
        eq(users.tenantId, body.tenantId),
        isNull(users.archivedAt),
        ne(users.id, params.id),
      ))
      .limit(1)

    if (emailConflict) {
      set.status = 409
      return {
        success: false,
        error: {
          code:    'EMAIL_CONFLICT',
          message: `A user with email "${target.email}" already exists in tenant "${targetTenant.name}"`,
        },
      }
    }

    const oldTenantId = target.tenantId

    try {
      await withTransaction(async () => {
        await lockTenant(target.tenantId)
        if (await isLastActiveAdmin(target.tenantId, target.id, target.roleCode, target.isActive)) {
          throw new RouteError(422, lastAdminError)
        }
        await db.update(users)
          .set({
            tenantId:     body.tenantId,
            tokenVersion: sql`${users.tokenVersion} + 1`,
          })
          .where(eq(users.id, params.id))

        await writeAudit({
          tenantId:   body.tenantId,
          entityType: ENTITY_TYPE.USER,
          entityId:   params.id,
          action:     AUDIT_ACTION.UPDATE,
          actorId:    user.sub,
          diff:       buildDiff({ tenantId: oldTenantId }, { tenantId: body.tenantId }),
        })
      })
    } catch (err) {
      if (err instanceof RouteError) return reply(set, err)
      if (isDuplicateKey(err)) {
        set.status = 409
        return {
          success: false,
          error: {
            code:    'EMAIL_CONFLICT',
            message: `A user with email "${target.email}" already exists in tenant "${targetTenant.name}"`,
          },
        }
      }
      throw err
    }

    return { success: true, data: { message: `User reassigned to tenant "${targetTenant.name}"` } }
  }, {
    params: t.Object({ id: t.Numeric() }),
    body: t.Object({ tenantId: t.Number({ minimum: 1 }) }),
    detail: { tags: ['users'], summary: 'Reassign user to a different tenant (super_admin only)' },
  })

  // ─── PATCH /users/:id/password — change password ────────────────────────────
  .patch('/:id/password', async ({ user, params, body, set }) => {
    const isSelf = user.sub === params.id

    if (!isSelf) requireRole(user, ROLE.ADMIN)

    if (!isSelf) {
      const isSuperAdmin = user.roleCode === ROLE.SUPER_ADMIN

      const [targetUser] = await db
        .select({ id: users.id, roleCode: lkpRole.code })
        .from(users)
        .innerJoin(lkpRole, eq(lkpRole.id, users.roleId))
        .where(
          isSuperAdmin
            ? and(eq(users.id, params.id), isNull(users.archivedAt))
            : and(eq(users.id, params.id), eq(users.tenantId, user.tenantId), isNull(users.archivedAt)),
        )
        .limit(1)

      if (!targetUser) {
        set.status = 404
        return { success: false, error: { code: 'NOT_FOUND', message: 'User not found' } }
      }

      // A reset takes over the account, so an admin may reset only users ranked
      // strictly below them. Peers (admin -> admin) and higher need a super admin.
      if (!isSuperAdmin && roleRank(targetUser.roleCode) >= roleRank(user.roleCode)) {
        set.status = 403
        return {
          success: false,
          error: { code: 'FORBIDDEN', message: 'Only a super admin can reset the password of a user at or above your rank' },
        }
      }
    }

    const [target] = await db
      .select({ id: users.id, passwordHash: users.passwordHash, tenantId: users.tenantId })
      .from(users)
      .where(eq(users.id, params.id))
      .limit(1)

    if (!target) {
      set.status = 404
      return { success: false, error: { code: 'NOT_FOUND', message: 'User not found' } }
    }

    if (isSelf) {
      if (!body.currentPassword) {
        set.status = 422
        return { success: false, error: { code: 'MISSING_CURRENT_PASSWORD', message: 'Current password is required' } }
      }
      const valid = await Bun.password.verify(body.currentPassword, target.passwordHash)
      if (!valid) {
        set.status = 401
        return { success: false, error: { code: 'INVALID_PASSWORD', message: 'Current password is incorrect' } }
      }
    }

    const newHash = await Bun.password.hash(body.newPassword, { algorithm: 'bcrypt', cost: 12 })
    await withTransaction(async () => {
      await db.update(users).set({
        passwordHash: newHash,
        tokenVersion: sql`${users.tokenVersion} + 1`,
      }).where(eq(users.id, params.id))

      await writeAudit({
        tenantId:   target.tenantId,
        entityType: ENTITY_TYPE.USER,
        entityId:   params.id,
        action:     AUDIT_ACTION.UPDATE,
        actorId:    user.sub,
        diff:       { password: ['[redacted]', '[redacted]'] },
      })
    })

    return { success: true, data: { message: 'Password changed' } }
  }, {
    params: t.Object({ id: t.Numeric() }),
    body: t.Object({
      currentPassword: t.Optional(t.String()),
      newPassword:     t.String({ minLength: 8 }),
    }),
    detail: { tags: ['users'], summary: 'Change own password (requires currentPassword) or admin reset' },
  })

  // ─── DELETE /users/:id — soft archive user from tenant ───────────────────────
  .delete('/:id', async ({ user, params, set }) => {
    requireRole(user, ROLE.ADMIN)

    const isSuperAdmin = user.roleCode === ROLE.SUPER_ADMIN

    const [existing] = await db
      .select({
        id:         users.id,
        email:      users.email,
        archivedAt: users.archivedAt,
        tenantId:   users.tenantId,
        roleCode:   lkpRole.code,
        isActive:   users.isActive,
      })
      .from(users)
      .innerJoin(lkpRole, eq(lkpRole.id, users.roleId))
      .where(
        isSuperAdmin
          ? eq(users.id, params.id)
          : and(eq(users.id, params.id), eq(users.tenantId, user.tenantId)),
      )
      .limit(1)

    if (!existing) {
      set.status = 404
      return { success: false, error: { code: 'NOT_FOUND', message: 'User not found' } }
    }

    if (existing.archivedAt) return { success: true, data: { message: 'Already archived' } }

    const blocked = higherRankError(user.roleCode, existing.roleCode)
    if (blocked) {
      set.status = 403
      return { success: false, error: { code: 'FORBIDDEN', message: blocked } }
    }

    try {
      await withTransaction(async () => {
        await lockTenant(existing.tenantId)
        if (await isLastActiveAdmin(existing.tenantId, existing.id, existing.roleCode, existing.isActive)) {
          throw new RouteError(422, lastAdminError)
        }
        await db.update(users)
          .set({
            email:        retiredEmail(existing.id, existing.email),
            archivedAt:   new Date(),
            isActive:     false,
            archivedBy:   user.sub,
            tokenVersion: sql`${users.tokenVersion} + 1`,
          })
          .where(eq(users.id, params.id))

        await writeAudit({
          tenantId:   existing.tenantId,
          entityType: ENTITY_TYPE.USER,
          entityId:   params.id,
          action:     AUDIT_ACTION.DELETE,
          actorId:    user.sub,
        })
      })
    } catch (err) {
      if (err instanceof RouteError) return reply(set, err)
      throw err
    }

    return { success: true, data: { message: 'User archived' } }
  }, {
    params: t.Object({ id: t.Numeric() }),
    detail: { tags: ['users'], summary: 'Archive user (soft delete, admin+)' },
  })
