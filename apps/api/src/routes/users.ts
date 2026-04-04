import { Elysia, t } from 'elysia'
import { db } from '../lib/db'
import { authGuard, requireRole } from '../middleware/auth'
import { users, tenantUsers, lkpRole, tenants } from '@kaizen/db'
import { eq, and, isNull, count } from 'drizzle-orm'
import { ROLE } from '@kaizen/shared'

export const userRoutes = new Elysia({ prefix: '/users' })
  .use(authGuard)

  // ─── GET /users — list all users in the caller's tenant ──────────────────────
  .get('/', async ({ user }) => {
    requireRole(user, ROLE.ADMIN)

    const rows = await db
      .select({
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
        roleId:      tenantUsers.roleId,
        memberIsActive: tenantUsers.isActive,
      })
      .from(tenantUsers)
      .innerJoin(users,   eq(users.id,   tenantUsers.userId))
      .innerJoin(lkpRole, eq(lkpRole.id, tenantUsers.roleId))
      .where(and(
        eq(tenantUsers.tenantId, user.tenantId),
        isNull(tenantUsers.archivedAt),
      ))

    return { success: true, data: rows }
  }, {
    detail: { tags: ['users'], summary: 'List all users in tenant (admin+)' },
  })

  // ─── POST /users — invite / create a new user in this tenant ─────────────────
  .post('/', async ({ user, body, set }) => {
    requireRole(user, ROLE.ADMIN)

    // Look up roleId from code
    const [role] = await db
      .select({ id: lkpRole.id })
      .from(lkpRole)
      .where(eq(lkpRole.code, body.roleCode))

    if (!role) {
      set.status = 422
      return { success: false, error: { code: 'INVALID_ROLE', message: `Unknown role: ${body.roleCode}` } }
    }

    // Fail if email already used
    const [existing] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, body.email))

    if (existing) {
      // User exists — add to this tenant if not already a member
      const [membership] = await db
        .select({ id: tenantUsers.id })
        .from(tenantUsers)
        .where(and(eq(tenantUsers.tenantId, user.tenantId), eq(tenantUsers.userId, existing.id)))

      if (membership) {
        set.status = 409
        return { success: false, error: { code: 'ALREADY_MEMBER', message: 'User is already a member of this tenant' } }
      }

      await db.insert(tenantUsers).values({
        tenantId: user.tenantId,
        userId:   existing.id,
        roleId:   role.id,
        isActive: true,
      })

      set.status = 201
      return { success: true, data: { userId: existing.id, message: 'Existing user added to tenant' } }
    }

    // New user — create and add to tenant
    const passwordHash = await Bun.password.hash(body.password, { algorithm: 'bcrypt', cost: 12 })

    const [insertResult] = await db.insert(users).values({
      email:        body.email,
      passwordHash,
      firstName:    body.firstName,
      lastName:     body.lastName,
      isSuperAdmin: false,
      isActive:     true,
    }).execute() as any

    const newUserId = (insertResult as any).insertId

    await db.insert(tenantUsers).values({
      tenantId: user.tenantId,
      userId:   newUserId,
      roleId:   role.id,
      isActive: true,
    })

    set.status = 201
    return { success: true, data: { userId: newUserId } }
  }, {
    body: t.Object({
      email:     t.String({ format: 'email' }),
      firstName: t.String({ minLength: 1 }),
      lastName:  t.String({ minLength: 1 }),
      password:  t.String({ minLength: 8 }),
      roleCode:  t.String(),
    }),
    detail: { tags: ['users'], summary: 'Create a new user and add to tenant (admin+)' },
  })

  // ─── GET /users/:id ───────────────────────────────────────────────────────────
  .get('/:id', async ({ user, params, set }) => {
    requireRole(user, ROLE.ADMIN)

    const [row] = await db
      .select({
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
        roleId:      tenantUsers.roleId,
        memberIsActive: tenantUsers.isActive,
      })
      .from(tenantUsers)
      .innerJoin(users,   eq(users.id,   tenantUsers.userId))
      .innerJoin(lkpRole, eq(lkpRole.id, tenantUsers.roleId))
      .where(and(
        eq(tenantUsers.tenantId, user.tenantId),
        eq(tenantUsers.userId,   params.id),
        isNull(tenantUsers.archivedAt),
      ))
      .limit(1)

    if (!row) {
      set.status = 404
      return { success: false, error: { code: 'NOT_FOUND', message: 'User not found in tenant' } }
    }

    return { success: true, data: row }
  }, {
    params: t.Object({ id: t.Numeric() }),
    detail: { tags: ['users'], summary: 'Get a user in tenant (admin+)' },
  })

  // ─── PATCH /users/:id — update name / active status ──────────────────────────
  .patch('/:id', async ({ user, params, body, set }) => {
    requireRole(user, ROLE.ADMIN)

    // Verify membership
    const [membership] = await db
      .select({ userId: tenantUsers.userId })
      .from(tenantUsers)
      .where(and(
        eq(tenantUsers.tenantId, user.tenantId),
        eq(tenantUsers.userId,   params.id),
        isNull(tenantUsers.archivedAt),
      ))
      .limit(1)

    if (!membership) {
      set.status = 404
      return { success: false, error: { code: 'NOT_FOUND', message: 'User not found in tenant' } }
    }

    // Membership active status is tenant-scoped; never toggle global users.isActive here.
    if (body.isActive !== undefined) {
      await db.update(tenantUsers)
        .set({ isActive: body.isActive })
        .where(and(
          eq(tenantUsers.tenantId, user.tenantId),
          eq(tenantUsers.userId, params.id),
          isNull(tenantUsers.archivedAt),
        ))
    }

    const profileUpdates: Record<string, unknown> = {}
    if (body.firstName !== undefined) profileUpdates.firstName = body.firstName
    if (body.lastName  !== undefined) profileUpdates.lastName  = body.lastName

    // Global profile fields are shared across tenants.
    // Block tenant-admin profile edits when user belongs to multiple active tenants.
    if (Object.keys(profileUpdates).length > 0) {
      const [{ memberships }] = await db
        .select({ memberships: count() })
        .from(tenantUsers)
        .where(and(
          eq(tenantUsers.userId, params.id),
          isNull(tenantUsers.archivedAt),
        ))

      if (Number(memberships) > 1) {
        set.status = 409
        return {
          success: false,
          error: {
            code: 'MULTI_TENANT_PROFILE_LOCK',
            message: 'Cannot update global profile fields for a user who belongs to multiple tenants',
          },
        }
      }

      await db.update(users).set(profileUpdates as any).where(eq(users.id, params.id))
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

    const [role] = await db
      .select({ id: lkpRole.id })
      .from(lkpRole)
      .where(eq(lkpRole.code, body.roleCode))

    if (!role) {
      set.status = 422
      return { success: false, error: { code: 'INVALID_ROLE', message: `Unknown role: ${body.roleCode}` } }
    }

    const result = await db.update(tenantUsers)
      .set({ roleId: role.id })
      .where(and(
        eq(tenantUsers.tenantId, user.tenantId),
        eq(tenantUsers.userId,   params.id),
        isNull(tenantUsers.archivedAt),
      ))

    return { success: true, data: { message: 'Role updated' } }
  }, {
    params: t.Object({ id: t.Numeric() }),
    body: t.Object({ roleCode: t.String() }),
    detail: { tags: ['users'], summary: 'Change a user\'s role in the tenant (admin+)' },
  })

  // ─── PATCH /users/:id/password — change password ────────────────────────────
  // Self: requires currentPassword. Admin changing another user's password: skips verification.
  .patch('/:id/password', async ({ user, params, body, set }) => {
    const isSelf = user.sub === params.id

    // Non-admins can only change their own password
    if (!isSelf) requireRole(user, ROLE.ADMIN)

    // Admin changing another user: verify target is a member of this tenant
    if (!isSelf) {
      const [membership] = await db
        .select({ id: tenantUsers.id })
        .from(tenantUsers)
        .where(and(
          eq(tenantUsers.tenantId, user.tenantId),
          eq(tenantUsers.userId,   params.id),
          isNull(tenantUsers.archivedAt),
        ))
        .limit(1)

      if (!membership) {
        set.status = 404
        return { success: false, error: { code: 'NOT_FOUND', message: 'User not found in tenant' } }
      }
    }

    // Fetch the target user's current hash
    const [target] = await db
      .select({ id: users.id, passwordHash: users.passwordHash })
      .from(users)
      .where(eq(users.id, params.id))
      .limit(1)

    if (!target) {
      set.status = 404
      return { success: false, error: { code: 'NOT_FOUND', message: 'User not found' } }
    }

    // Verify current password when the user is changing their own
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
    await db.update(users).set({ passwordHash: newHash }).where(eq(users.id, params.id))

    return { success: true, data: { message: 'Password changed' } }
  }, {
    params: t.Object({ id: t.Numeric() }),
    body: t.Object({
      currentPassword: t.Optional(t.String()),
      newPassword:     t.String({ minLength: 8 }),
    }),
    detail: { tags: ['users'], summary: 'Change own password (requires currentPassword) or admin reset' },
  })

  // ─── GET /users/:id/tenants — list all tenants a user belongs to (super-admin only) ───
  .get('/:id/tenants', async ({ user, params, set }) => {
    if (!user.isSuperAdmin) {
      set.status = 403
      return { success: false, error: { code: 'FORBIDDEN', message: 'Super-admin required' } }
    }

    const rows = await db
      .select({
        tenantId:   tenants.id,
        tenantName: tenants.name,
        tenantSlug: tenants.slug,
        roleCode:   lkpRole.code,
        roleLabel:  lkpRole.label,
        isActive:   tenantUsers.isActive,
      })
      .from(tenantUsers)
      .innerJoin(tenants,  eq(tenants.id,  tenantUsers.tenantId))
      .innerJoin(lkpRole,  eq(lkpRole.id,  tenantUsers.roleId))
      .where(and(
        eq(tenantUsers.userId, params.id),
        isNull(tenantUsers.archivedAt),
      ))
      .orderBy(tenants.name)

    return { success: true, data: rows }
  }, {
    params: t.Object({ id: t.Numeric() }),
    detail: { tags: ['users'], summary: 'List all tenants a user belongs to (super-admin only)' },
  })

  // ─── POST /users/:id/tenants — add user to a tenant (super-admin only) ──────
  .post('/:id/tenants', async ({ user, params, body, set }) => {
    if (!user.isSuperAdmin) {
      set.status = 403
      return { success: false, error: { code: 'FORBIDDEN', message: 'Super-admin required' } }
    }

    // Verify target user exists
    const [targetUser] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.id, params.id))
      .limit(1)

    if (!targetUser) {
      set.status = 404
      return { success: false, error: { code: 'NOT_FOUND', message: 'User not found' } }
    }

    // Verify tenant exists
    const [tenant] = await db
      .select({ id: tenants.id })
      .from(tenants)
      .where(and(eq(tenants.id, body.tenantId), isNull(tenants.archivedAt)))
      .limit(1)

    if (!tenant) {
      set.status = 404
      return { success: false, error: { code: 'NOT_FOUND', message: 'Tenant not found' } }
    }

    // Look up role
    const [role] = await db
      .select({ id: lkpRole.id })
      .from(lkpRole)
      .where(eq(lkpRole.code, body.roleCode))
      .limit(1)

    if (!role) {
      set.status = 422
      return { success: false, error: { code: 'INVALID_ROLE', message: `Unknown role: ${body.roleCode}` } }
    }

    // Check for existing (including archived) membership
    const [existing] = await db
      .select({ id: tenantUsers.id, archivedAt: tenantUsers.archivedAt })
      .from(tenantUsers)
      .where(and(eq(tenantUsers.tenantId, body.tenantId), eq(tenantUsers.userId, params.id)))
      .limit(1)

    if (existing) {
      if (!existing.archivedAt) {
        set.status = 409
        return { success: false, error: { code: 'ALREADY_MEMBER', message: 'User is already a member of this tenant' } }
      }
      // Re-activate archived membership
      await db.update(tenantUsers)
        .set({ archivedAt: null, isActive: true, roleId: role.id })
        .where(eq(tenantUsers.id, existing.id))
    } else {
      await db.insert(tenantUsers).values({
        tenantId: body.tenantId,
        userId:   params.id,
        roleId:   role.id,
        isActive: true,
      })
    }

    set.status = 201
    return { success: true, data: { message: 'User added to tenant' } }
  }, {
    params: t.Object({ id: t.Numeric() }),
    body: t.Object({
      tenantId: t.Number(),
      roleCode: t.String(),
    }),
    detail: { tags: ['users'], summary: 'Add user to a tenant (super-admin only)' },
  })

  // ─── DELETE /users/:id/tenants/:tenantId — remove user from a specific tenant (super-admin only) ───
  .delete('/:id/tenants/:tenantId', async ({ user, params, set }) => {
    if (!user.isSuperAdmin) {
      set.status = 403
      return { success: false, error: { code: 'FORBIDDEN', message: 'Super-admin required' } }
    }

    const [membership] = await db
      .select({ id: tenantUsers.id })
      .from(tenantUsers)
      .where(and(
        eq(tenantUsers.tenantId, params.tenantId),
        eq(tenantUsers.userId,   params.id),
        isNull(tenantUsers.archivedAt),
      ))
      .limit(1)

    if (!membership) {
      set.status = 404
      return { success: false, error: { code: 'NOT_FOUND', message: 'Membership not found' } }
    }

    await db.update(tenantUsers)
      .set({ archivedAt: new Date(), isActive: false })
      .where(eq(tenantUsers.id, membership.id))

    return { success: true, data: { message: 'User removed from tenant' } }
  }, {
    params: t.Object({ id: t.Numeric(), tenantId: t.Numeric() }),
    detail: { tags: ['users'], summary: 'Remove user from a specific tenant (super-admin only)' },
  })

  // ─── DELETE /users/:id — remove user from tenant (soft archive membership) ───
  .delete('/:id', async ({ user, params, set }) => {
    requireRole(user, ROLE.ADMIN)

    const [membership] = await db
      .select({ id: tenantUsers.id })
      .from(tenantUsers)
      .where(and(
        eq(tenantUsers.tenantId, user.tenantId),
        eq(tenantUsers.userId,   params.id),
        isNull(tenantUsers.archivedAt),
      ))
      .limit(1)

    if (!membership) {
      set.status = 404
      return { success: false, error: { code: 'NOT_FOUND', message: 'User not found in tenant' } }
    }

    await db.update(tenantUsers)
      .set({ archivedAt: new Date(), isActive: false })
      .where(eq(tenantUsers.id, membership.id))

    return { success: true, data: { message: 'User removed from tenant' } }
  }, {
    params: t.Object({ id: t.Numeric() }),
    detail: { tags: ['users'], summary: 'Remove user from tenant (soft archive membership, admin+)' },
  })
