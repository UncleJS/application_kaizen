import { describe, it, expect } from 'bun:test'
import { requireRole, requireTenant } from '../middleware/auth'
import { ROLE } from '@kaizen/shared'
import type { JwtPayload } from '@kaizen/shared'

function makeUser(overrides: Partial<JwtPayload> = {}): JwtPayload {
  return {
    sub: 1,
    jti: 'test-jti',
    email: 'user@example.com',
    tenantId: 1,
    tenantName: 'Tenant One',
    roleCode: ROLE.CONTRIBUTOR,
    firstName: 'Test',
    lastName: 'User',
    isSuperAdmin: false,
    tokenVersion: 0,
    iat: Math.floor(Date.now() / 1000),
    exp: Math.floor(Date.now() / 1000) + 3600,
    ...overrides,
  }
}

describe('auth guard helpers', () => {
  it('requireRole allows higher role and blocks lower role', () => {
    const admin = makeUser({ roleCode: ROLE.ADMIN })
    expect(() => requireRole(admin, ROLE.MANAGER)).not.toThrow()

    const viewer = makeUser({ roleCode: ROLE.VIEWER })
    expect(() => requireRole(viewer, ROLE.CONTRIBUTOR)).toThrow()
  })

  it('requireTenant allows same-tenant and blocks cross-tenant', () => {
    const user = makeUser({ tenantId: 9 })
    expect(() => requireTenant(user, 9)).not.toThrow()
    expect(() => requireTenant(user, 10)).toThrow()
  })

  it('requireTenant bypasses checks for super admin role', () => {
    const superAdmin = makeUser({ roleCode: ROLE.SUPER_ADMIN, tenantId: 1 })
    expect(() => requireTenant(superAdmin, 999)).not.toThrow()
  })
})
