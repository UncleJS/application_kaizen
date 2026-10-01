import { Elysia, t } from 'elysia'
import { login, verifyToken, revokeToken, readRequestToken, sessionCookie, clearSessionCookie, sessionMaxAgeSeconds } from '../services/auth.service'
import { db, withTransaction } from '../lib/db'
import { authAttempts } from '@kaizen/db'
import { and, eq, isNull, sql } from 'drizzle-orm'
import { ERROR_CODE } from '@kaizen/shared'

const LOGIN_WINDOW_MS = 15 * 60 * 1000
const LOGIN_MAX_ATTEMPTS = 8

function firstRow(result: unknown): Record<string, unknown> | undefined {
  if (Array.isArray(result)) {
    const head = result[0]
    if (Array.isArray(head)) return head[0] as Record<string, unknown> | undefined
    if (head && typeof head === 'object') return head as Record<string, unknown>
  }
  if (result && typeof result === 'object' && 'rows' in result) {
    const rows = (result as { rows: unknown[] }).rows
    return rows[0] as Record<string, unknown> | undefined
  }
  return undefined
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
  const emailNormalized = key.email.toLowerCase()

  return withTransaction(async () => {
    await db.execute(sql`SET @kaizen_login_limited = 0`)
    // attempts and window are assigned before archived_at is cleared, so a
    // reused row still sees the previous archive flag and window.
    await db.execute(sql`
      INSERT INTO auth_attempts (ip_address, email, tenant_id, attempts)
      VALUES (${key.ip}, ${emailNormalized}, ${key.tenantId}, 1)
      ON DUPLICATE KEY UPDATE
        attempts = IF(
          window_start_UTC <= DATE_SUB(UTC_TIMESTAMP(), INTERVAL 15 MINUTE) OR archived_at_UTC IS NOT NULL,
          1,
          IF(attempts >= ${LOGIN_MAX_ATTEMPTS}, IF(@kaizen_login_limited := 1, attempts, attempts), attempts + 1)
        ),
        window_start_UTC = IF(
          window_start_UTC <= DATE_SUB(UTC_TIMESTAMP(), INTERVAL 15 MINUTE) OR archived_at_UTC IS NOT NULL,
          UTC_TIMESTAMP(),
          window_start_UTC
        ),
        last_attempt_at_UTC = UTC_TIMESTAMP(),
        tenant_id = ${key.tenantId},
        archived_at_UTC = NULL
    `)

    const flag = firstRow(await db.execute(sql`SELECT @kaizen_login_limited AS limited`))
    const [row] = await db
      .select({ id: authAttempts.id, windowStartAt: authAttempts.windowStartAt })
      .from(authAttempts)
      .where(and(
        eq(authAttempts.ipAddress, key.ip),
        eq(authAttempts.email, emailNormalized),
      ))
      .limit(1)

    const limited = Number(flag?.limited ?? 0) === 1
    const windowEndMs = (row?.windowStartAt?.getTime() ?? Date.now()) + LOGIN_WINDOW_MS
    return {
      limited,
      retryAfterSeconds: limited ? Math.max(1, Math.ceil((windowEndMs - Date.now()) / 1000)) : 0,
      attemptRowId: row?.id ?? null,
    }
  })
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
