import { Elysia, t } from 'elysia'
import { login, verifyToken, revokeToken, readRequestToken, sessionCookie, clearSessionCookie, sessionMaxAgeSeconds } from '../services/auth.service'
import { db, insertAndGetId } from '../lib/db'
import { authAttempts } from '@kaizen/db'
import { and, desc, eq, gt, isNull, lt, sql } from 'drizzle-orm'
import { ERROR_CODE } from '@kaizen/shared'

const LOGIN_WINDOW_MS = 15 * 60 * 1000
const LOGIN_MAX_ATTEMPTS = 8

function attemptAffected(result: unknown): number {
  if (Array.isArray(result)) {
    const header = result[0] as { affectedRows?: number } | undefined
    if (typeof header?.affectedRows === 'number') return header.affectedRows
  }
  if (result && typeof result === 'object' && 'affectedRows' in result) {
    return Number((result as { affectedRows: number }).affectedRows)
  }
  return 0
}

function getClientIp(
  headers: Record<string, string | undefined>,
  server: { requestIP?: (req: Request) => { address?: string } | null } | null | undefined,
  request: Request,
): string {
  const socketIp = server?.requestIP?.(request)?.address
  if (process.env.TRUSTED_PROXY === '1') {
    const forwarded = headers['x-forwarded-for']?.split(',')[0]?.trim()
    if (forwarded) return forwarded
  }
  return socketIp || 'unknown'
}

interface RateLimitKey {
  ip:       string
  email:    string
  tenantId: number
}

interface RateLimitVerdict {
  limited:           boolean
  retryAfterSeconds: number
  attemptRowId:      number | null  // active row to clear on successful login
}

// Records this login attempt and returns whether the caller is rate-limited.
// Persisted in the auth_attempts table so the limit survives restarts and
// is consistent across API replicas.
async function recordAndCheckRateLimit(key: RateLimitKey): Promise<RateLimitVerdict> {
  const windowStart = new Date(Date.now() - LOGIN_WINDOW_MS)
  const emailNormalized = key.email.toLowerCase()

  // Look up an active window row, if any.
  const [active] = await db
    .select({
      id:            authAttempts.id,
      attempts:      authAttempts.attempts,
      windowStartAt: authAttempts.windowStartAt,
    })
    .from(authAttempts)
    .where(and(
      eq(authAttempts.ipAddress, key.ip),
      eq(authAttempts.email,     emailNormalized),
      eq(authAttempts.tenantId,  key.tenantId),
      isNull(authAttempts.archivedAt),
      gt(authAttempts.windowStartAt, windowStart),
    ))
    .orderBy(desc(authAttempts.id))
    .limit(1)

  if (active) {
    if (active.attempts >= LOGIN_MAX_ATTEMPTS) {
      const windowEndMs = active.windowStartAt.getTime() + LOGIN_WINDOW_MS
      return {
        limited:           true,
        retryAfterSeconds: Math.max(1, Math.ceil((windowEndMs - Date.now()) / 1000)),
        attemptRowId:      active.id,
      }
    }
    const result = await db.update(authAttempts)
      .set({ attempts: sql`${authAttempts.attempts} + 1`, lastAttemptAt: new Date() })
      .where(and(
        eq(authAttempts.id, active.id),
        lt(authAttempts.attempts, LOGIN_MAX_ATTEMPTS),
      ))
      .execute() as unknown as { affectedRows?: number }[]
    const affected = attemptAffected(result)
    if (!affected) {
      const windowEndMs = active.windowStartAt.getTime() + LOGIN_WINDOW_MS
      return {
        limited:           true,
        retryAfterSeconds: Math.max(1, Math.ceil((windowEndMs - Date.now()) / 1000)),
        attemptRowId:      active.id,
      }
    }
    return { limited: false, retryAfterSeconds: 0, attemptRowId: active.id }
  }

  // No active window — start a new one.
  const newId = await insertAndGetId(authAttempts, {
    ipAddress: key.ip,
    email:     emailNormalized,
    tenantId:  key.tenantId,
    attempts:  1,
  })
  return { limited: false, retryAfterSeconds: 0, attemptRowId: newId || null }
}

// On successful login, soft-archive the attempt row so a future failed
// login does not see the prior count.
async function clearRateLimitRow(rowId: number | null): Promise<void> {
  if (!rowId) return
  await db.update(authAttempts)
    .set({ archivedAt: new Date() })
    .where(and(eq(authAttempts.id, rowId), isNull(authAttempts.archivedAt)))
}

export const authRoutes = new Elysia({ prefix: '/auth' })

  // ─── POST /auth/login ────────────────────────────────────────────────────────
  .post('/login', async ({ body, headers, set, server, request }) => {
    const limit = await recordAndCheckRateLimit({
      ip:       getClientIp(headers, server, request),
      email:    body.email,
      tenantId: body.tenantId,
    })

    if (limit.limited) {
      set.status = 429
      set.headers['retry-after'] = String(limit.retryAfterSeconds)
      return {
        success: false,
        error: {
          code: ERROR_CODE.RATE_LIMITED,
          message: `Too many login attempts. Retry in ${limit.retryAfterSeconds}s`,
        },
      }
    }

    const result = await login(body.email, body.password, body.tenantId)

    if (!result) {
      set.status = 401
      return {
        success: false,
        error: { code: ERROR_CODE.INVALID_CREDENTIALS, message: 'Invalid email, password, or tenant' },
      }
    }

    await clearRateLimitRow(limit.attemptRowId)

    set.headers['set-cookie'] = sessionCookie(result.token)

    return {
      success: true,
      data: {
        // Returned for non-browser API clients. The web app must not persist this.
        token: result.token,
        user:  result.user,
        expiresIn: sessionMaxAgeSeconds(),
      },
    }
  }, {
    body: t.Object({
      email:    t.String({ format: 'email' }),
      password: t.String({ minLength: 8 }),
      tenantId: t.Number({ minimum: 1 }),
    }),
    detail: {
      tags:        ['auth'],
      summary:     'Login with email + password',
      description: 'Sets an httpOnly session cookie and also returns the JWT for non-browser clients.',
    },
  })

  // ─── POST /auth/logout ───────────────────────────────────────────────────────
  // Revokes current JWT by jti denylist entry.
  .post('/logout', async ({ headers, set }) => {
    set.headers['set-cookie'] = clearSessionCookie()
    const token = readRequestToken(headers)
    if (token) {
      const payload = await verifyToken(token, { ignoreRevoked: true })
      if (payload) await revokeToken(payload)
    }

    return { success: true, data: { message: 'Logged out. Token revoked.' } }
  }, {
    detail: {
      tags:    ['auth'],
      summary: 'Logout and revoke current JWT',
    },
  })

  // ─── GET /auth/me ────────────────────────────────────────────────────────────
  .get('/me', async ({ headers, set }) => {
    const token = readRequestToken(headers)
    if (!token) {
      set.status = 401
      return { success: false, error: { code: ERROR_CODE.UNAUTHORIZED, message: 'Missing session' } }
    }

    const payload = await verifyToken(token)

    if (!payload) {
      set.status = 401
      return { success: false, error: { code: ERROR_CODE.UNAUTHORIZED, message: 'Invalid or expired token' } }
    }

    return {
      success: true,
      data: {
        sub:          payload.sub,
        email:        payload.email,
        tenantId:     payload.tenantId,
        tenantName:   payload.tenantName,
        roleCode:     payload.roleCode,
        firstName:    payload.firstName,
        lastName:     payload.lastName,
        isSuperAdmin: payload.isSuperAdmin,
        exp:          payload.exp,
        iat:          payload.iat,
      },
    }
  }, {
    detail: {
      tags:    ['auth'],
      summary: 'Get current user from JWT',
      description: 'Decodes the Bearer token and returns the authenticated user context.',
    },
  })
