import Elysia from 'elysia'
import { readRequestToken, verifyToken } from '../services/auth.service'
import type { JwtPayload } from '@kaizen/shared'
import { ROLE } from '@kaizen/shared'

// ─── Auth guard plugin ────────────────────────────────────────────────────────
// Usage: app.use(authGuard)  — or use .derive() in a specific route group.
//
// Attaches `ctx.user` (JwtPayload) to the request context.
// Accepts the httpOnly session cookie or a Bearer token (API clients and tests).

export const authGuard = new Elysia({ name: 'auth-guard' })
  .derive({ as: 'scoped' }, async ({ headers, set }) => {
    const token = readRequestToken(headers)

    if (!token) {
      set.status = 401
      throw new Error('Missing session')
    }

    const payload = await verifyToken(token)

    if (!payload) {
      set.status = 401
      throw new Error('Invalid or expired token')
    }

    return { user: payload as JwtPayload }
  })

// ─── requireRole ─────────────────────────────────────────────────────────────
// Inline role guard factory — use inside a route handler:
//   requireRole(ctx, [ROLE.ADMIN, ROLE.MANAGER])
//
// Throws 403 if the authenticated user's role is not in the allowed list.

const ROLE_RANK: Record<string, number> = {
  [ROLE.SUPER_ADMIN]: 50,
  [ROLE.ADMIN]:       40,
  [ROLE.MANAGER]:     30,
  [ROLE.CONTRIBUTOR]: 20,
  [ROLE.VIEWER]:      10,
}

export function roleRank(code: string): number {
  return ROLE_RANK[code] ?? 0
}

/** Null when the caller may change a user who currently has targetRole. */
export function higherRankError(callerRole: string, targetRole: string): string | null {
  if (roleRank(targetRole) > roleRank(callerRole)) {
    return 'Cannot change a user ranked above you'
  }
  return null
}

/** Null when the caller may assign targetRole. Otherwise a 403 message. */
export function assignRoleError(callerRole: string, targetRole: string): string | null {
  if (!(targetRole in ROLE_RANK)) return 'Unknown role'
  if (targetRole === ROLE.SUPER_ADMIN && callerRole !== ROLE.SUPER_ADMIN) {
    return 'Only a super admin can assign the super_admin role'
  }
  if (roleRank(targetRole) > roleRank(callerRole)) {
    return 'Cannot assign a role above your own'
  }
  return null
}

export function requireRole(
  user: JwtPayload,
  minRole: string,
): void {
  const userRank = ROLE_RANK[user.roleCode] ?? 0
  const minRank  = ROLE_RANK[minRole]       ?? 0

  if (userRank < minRank) {
    throw Object.assign(new Error('Insufficient permissions'), { status: 403 })
  }
}

// ─── requireTenant ────────────────────────────────────────────────────────────
// Verify that a resource's tenantId matches the authenticated user's tenantId.
// Super admins bypass tenant scoping.

export function requireTenant(user: JwtPayload, resourceTenantId: number): void {
  if (user.roleCode === ROLE.SUPER_ADMIN) return

  if (user.tenantId !== resourceTenantId) {
    throw Object.assign(new Error('Resource belongs to a different tenant'), { status: 403 })
  }
}
