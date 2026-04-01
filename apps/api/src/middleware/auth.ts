import Elysia from 'elysia'
import { verifyToken } from '../services/auth.service'
import type { JwtPayload } from '@kaizen/shared'
import { ROLE } from '@kaizen/shared'

// ─── Auth guard plugin ────────────────────────────────────────────────────────
// Usage: app.use(authGuard)  — or use .derive() in a specific route group.
//
// Attaches `ctx.user` (JwtPayload) to the request context.
// Returns 401 if no valid Bearer token is present.

export const authGuard = new Elysia({ name: 'auth-guard' })
  .derive({ as: 'global' }, async ({ headers, set }) => {
    const authHeader = headers['authorization']

    if (!authHeader?.startsWith('Bearer ')) {
      set.status = 401
      throw new Error('Missing or malformed Authorization header')
    }

    const token   = authHeader.slice(7)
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
