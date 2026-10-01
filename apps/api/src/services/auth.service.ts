import { db } from '../lib/db'
import { logger } from '../lib/logger'
import { users, lkpRole, tenants, revokedTokens } from '@kaizen/db'
import { eq, and, isNull, sql } from 'drizzle-orm'
import { SignJWT, jwtVerify } from 'jose'
import type { JwtPayload } from '@kaizen/shared'

// ─── Constants ────────────────────────────────────────────────────────────────

const JWT_SECRET_RAW  = process.env.JWT_SECRET ?? 'change-me-in-production-minimum-32-chars!!'
const DUMMY_PASSWORD_HASH = await Bun.password.hash('kaizen-login-timing-pad', { algorithm: 'bcrypt', cost: 12 })
const JWT_EXPIRES_IN  = Number(process.env.JWT_EXPIRES_IN_SECONDS ?? 28800) // 8 hours

export const SESSION_COOKIE = 'kaizen_session'

export function sessionMaxAgeSeconds(): number {
  return JWT_EXPIRES_IN
}

function cookieFlags(): string {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : ''
  return `HttpOnly; SameSite=Lax; Path=/${secure}`
}

export function sessionCookie(token: string): string {
  return `${SESSION_COOKIE}=${encodeURIComponent(token)}; ${cookieFlags()}; Max-Age=${JWT_EXPIRES_IN}`
}

export function clearSessionCookie(): string {
  return `${SESSION_COOKIE}=; ${cookieFlags()}; Max-Age=0`
}

/** Bearer header wins so API tests keep working; browsers send the httpOnly cookie. */
export function readRequestToken(headers: Record<string, string | undefined>): string | null {
  const auth = headers.authorization ?? headers.Authorization
  if (auth?.startsWith('Bearer ')) {
    const token = auth.slice(7).trim()
    if (token) return token
  }
  const raw = headers.cookie ?? headers.Cookie
  if (!raw) return null
  for (const part of raw.split(';')) {
    const trimmed = part.trim()
    const eqAt = trimmed.indexOf('=')
    if (eqAt <= 0) continue
    if (trimmed.slice(0, eqAt) !== SESSION_COOKIE) continue
    const value = trimmed.slice(eqAt + 1)
    if (!value) return null
    try {
      return decodeURIComponent(value)
    } catch {
      return value
    }
  }
  return null
}

if (JWT_SECRET_RAW.startsWith('change-me') || JWT_SECRET_RAW.length < 32) {
  throw new Error('JWT_SECRET is not set to a secure value (must be non-default and at least 32 chars)')
}

function getSecretKey(): Uint8Array {
  return new TextEncoder().encode(JWT_SECRET_RAW)
}

function toJwtPayload(payload: unknown): JwtPayload | null {
  if (!payload || typeof payload !== 'object') return null
  const p = payload as Record<string, unknown>

  if (typeof p.sub !== 'number') return null
  if (typeof p.email !== 'string') return null
  if (typeof p.tenantId !== 'number') return null
  if (typeof p.roleCode !== 'string') return null
  if (typeof p.exp !== 'number') return null
  if (typeof p.iat !== 'number') return null
  if (typeof p.jti !== 'string' || p.jti.length === 0) return null
  if (typeof p.tokenVersion !== 'number') return null

  return p as JwtPayload
}

async function isTokenRevoked(jti: string): Promise<boolean> {
  const [row] = await db
    .select({ id: revokedTokens.id })
    .from(revokedTokens)
    .where(and(
      eq(revokedTokens.jti, jti),
      isNull(revokedTokens.archivedAt),
    ))
    .limit(1)

  return Boolean(row)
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
  // 1. Load user by email + tenant (combines old steps 1 and 3)
  const [user] = await db
    .select({
      id:           users.id,
      email:        users.email,
      passwordHash: users.passwordHash,
      firstName:    users.firstName,
      lastName:     users.lastName,
      isSuperAdmin: users.isSuperAdmin,
      isActive:     users.isActive,
      archivedAt:   users.archivedAt,
      tenantActive: tenants.isActive,
      tenantArchivedAt: tenants.archivedAt,
      tokenVersion: users.tokenVersion,
      roleCode:     lkpRole.code,
      tenantName:   tenants.name,
    })
    .from(users)
    .innerJoin(lkpRole,  eq(lkpRole.id,  users.roleId))
    .innerJoin(tenants,  eq(tenants.id,  users.tenantId))
    .where(and(
      eq(users.email,    email.toLowerCase().trim()),
      eq(users.tenantId, tenantId),
    ))
    .limit(1)

  // Both branches return the same null + same INVALID_CREDENTIALS error
  // upstream (apps/api/src/routes/auth.ts). That's deliberate: distinguishing
  // "user not found" from "wrong password" would let an attacker enumerate
  // valid emails by comparing response shapes/timings. Do not introduce
  // separate error messages here.
  if (!user || !user.isActive || user.archivedAt || !user.tenantActive || user.tenantArchivedAt) {
    await Bun.password.verify(password, DUMMY_PASSWORD_HASH)
    return null
  }

  // 2. Verify password using Bun's built-in bcrypt
  const valid = await Bun.password.verify(password, user.passwordHash)
  if (!valid) return null

  // 4. Update last_login_at (non-fatal if it fails)
  try {
    await db.update(users)
      .set({ lastLoginAt: new Date() })
      .where(eq(users.id, user.id))
  } catch (error) {
    logger.warn('auth: failed to update lastLoginAt', {
      userId: user.id,
      error:  error instanceof Error ? error.message : String(error),
    })
  }

  // 5. Sign JWT — include name + isSuperAdmin so /auth/me needs no extra DB call
  const now = Math.floor(Date.now() / 1000)
  const jti = crypto.randomUUID()
  const payload: JwtPayload = {
    sub:          user.id,
    jti,
    email:        user.email,
    tenantId,
    tenantName:   user.tenantName,
    roleCode:     user.roleCode,
    firstName:    user.firstName,
    lastName:     user.lastName,
    isSuperAdmin: user.isSuperAdmin,
    tokenVersion: user.tokenVersion,
    iat:          now,
    exp:          now + JWT_EXPIRES_IN,
  }

  const token = await new SignJWT(payload as any)
    .setProtectedHeader({ alg: 'HS256' })
    .setJti(jti)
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
      roleCode:    user.roleCode,
      tenantId,
      tenantName:  user.tenantName,
      isSuperAdmin: user.isSuperAdmin,
    },
  }
}

// ─── verifyToken ──────────────────────────────────────────────────────────────

export async function verifyToken(
  token: string,
  opts: { ignoreRevoked?: boolean } = {},
): Promise<JwtPayload | null> {
  try {
    // Pin the algorithm explicitly so a token forged with `alg: none` or a
    // public-key algorithm cannot bypass HMAC verification (defence in depth).
    const { payload } = await jwtVerify(token, getSecretKey(), { algorithms: ['HS256'] })
    const jwtPayload = toJwtPayload(payload)
    if (!jwtPayload) return null

    const [account] = await db
      .select({
        tokenVersion: users.tokenVersion,
        isActive:     users.isActive,
        archivedAt:   users.archivedAt,
        tenantActive: tenants.isActive,
        tenantArchivedAt: tenants.archivedAt,
      })
      .from(users)
      .innerJoin(tenants, eq(tenants.id, users.tenantId))
      .where(eq(users.id, jwtPayload.sub))
      .limit(1)

    if (!account || !account.isActive || account.archivedAt) return null
    if (!account.tenantActive || account.tenantArchivedAt) return null
    if (account.tokenVersion !== jwtPayload.tokenVersion) return null

    if (!opts.ignoreRevoked) {
      const revoked = await isTokenRevoked(jwtPayload.jti)
      if (revoked) return null
    }

    return jwtPayload
  } catch {
    return null
  }
}

export async function revokeToken(payload: JwtPayload): Promise<void> {
  if (!payload.jti) return

  const [existing] = await db
    .select({ id: revokedTokens.id })
    .from(revokedTokens)
    .where(and(
      eq(revokedTokens.jti, payload.jti),
      isNull(revokedTokens.archivedAt),
    ))
    .limit(1)

  if (existing) return

  await db.insert(revokedTokens).values({
    jti:       payload.jti,
    userId:    payload.sub,
    tenantId:  payload.tenantId,
    expiresAt: new Date(payload.exp * 1000),
    reason:    'logout',
  })
}

// ─── hashPassword ─────────────────────────────────────────────────────────────

/** Invalidate every outstanding JWT for this user. */
export async function revokeUserSessions(userId: number): Promise<void> {
  await db
    .update(users)
    .set({ tokenVersion: sql`${users.tokenVersion} + 1` })
    .where(eq(users.id, userId))
}

export async function hashPassword(plain: string): Promise<string> {
  return Bun.password.hash(plain, { algorithm: 'bcrypt', cost: 12 })
}
