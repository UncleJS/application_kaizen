import { db } from '../lib/db'
import { users, tenantUsers, lkpRole, tenants } from '@kaizen/db'
import { eq, and } from 'drizzle-orm'
import { SignJWT, jwtVerify } from 'jose'
import type { JwtPayload } from '@kaizen/shared'

// ─── Constants ────────────────────────────────────────────────────────────────

const JWT_SECRET_RAW  = process.env.JWT_SECRET ?? 'change-me-in-production-minimum-32-chars!!'
const JWT_EXPIRES_IN  = Number(process.env.JWT_EXPIRES_IN_SECONDS ?? 28800) // 8 hours

function getSecretKey(): Uint8Array {
  return new TextEncoder().encode(JWT_SECRET_RAW)
}

// ─── login ────────────────────────────────────────────────────────────────────

export interface LoginResult {
  token:   string
  payload: JwtPayload
  user: {
    sub:         number
    email:       string
    firstName:   string
    lastName:    string
    roleCode:    string
    tenantId:    number
    tenantName:  string
    isSuperAdmin: boolean
  }
}

export async function login(
  email:    string,
  password: string,
  tenantId: number,
): Promise<LoginResult | null> {
  // 1. Load user by email
  const [user] = await db
    .select()
    .from(users)
    .where(eq(users.email, email.toLowerCase().trim()))
    .limit(1)

  if (!user || !user.isActive || user.archivedAt) return null

  // 2. Verify password using Bun's built-in bcrypt
  const valid = await Bun.password.verify(password, user.passwordHash)
  if (!valid) return null

  // 3. Load tenant membership + role + tenant name
  const [membership] = await db
    .select({
      roleId:     tenantUsers.roleId,
      roleCode:   lkpRole.code,
      isActive:   tenantUsers.isActive,
      tenantName: tenants.name,
    })
    .from(tenantUsers)
    .innerJoin(lkpRole,   eq(lkpRole.id,   tenantUsers.roleId))
    .innerJoin(tenants,   eq(tenants.id,   tenantUsers.tenantId))
    .where(
      and(
        eq(tenantUsers.userId,   user.id),
        eq(tenantUsers.tenantId, tenantId),
        eq(tenantUsers.isActive, true),
      ),
    )
    .limit(1)

  if (!membership || !membership.isActive) return null

  // 4. Update last_login_at (fire-and-forget)
  db.update(users)
    .set({ lastLoginAt: new Date() })
    .where(eq(users.id, user.id))
    .catch(console.error)

  // 5. Sign JWT — include name + isSuperAdmin so /auth/me needs no extra DB call
  const now = Math.floor(Date.now() / 1000)
  const payload: JwtPayload = {
    sub:          user.id,
    email:        user.email,
    tenantId,
    tenantName:   membership.tenantName,
    roleCode:     membership.roleCode,
    firstName:    user.firstName,
    lastName:     user.lastName,
    isSuperAdmin: user.isSuperAdmin,
    iat:          now,
    exp:          now + JWT_EXPIRES_IN,
  }

  const token = await new SignJWT(payload as any)
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt(now)
    .setExpirationTime(now + JWT_EXPIRES_IN)
    .sign(getSecretKey())

  return {
    token,
    payload,
    user: {
      sub:         user.id,
      email:       user.email,
      firstName:   user.firstName,
      lastName:    user.lastName,
      roleCode:    membership.roleCode,
      tenantId,
      tenantName:  membership.tenantName,
      isSuperAdmin: user.isSuperAdmin,
    },
  }
}

// ─── verifyToken ──────────────────────────────────────────────────────────────

export async function verifyToken(token: string): Promise<JwtPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getSecretKey())
    return payload as unknown as JwtPayload
  } catch {
    return null
  }
}

// ─── hashPassword ─────────────────────────────────────────────────────────────

export async function hashPassword(plain: string): Promise<string> {
  return Bun.password.hash(plain, { algorithm: 'bcrypt', cost: 12 })
}
