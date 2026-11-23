import { Elysia, t } from 'elysia'
import { login, verifyToken, revokeToken, readRequestToken, sessionCookie, clearSessionCookie, sessionMaxAgeSeconds } from '../services/auth.service'
import { db, withTransaction } from '../lib/db'
import { authAttempts } from '@kaizen/db'
import { and, eq, isNull, sql } from 'drizzle-orm'
import { createHash, timingSafeEqual } from 'node:crypto'
import { ERROR_CODE } from '@kaizen/shared'

const LOGIN_WINDOW_MS = 15 * 60 * 1000
const LOGIN_MAX_ATTEMPTS = 8

// Per-email backoff across all IPs. It slows guessing from addresses that
// keep failing; an attacker rotating addresses still gets one free attempt
// per fresh IP (by design, so a lockout never blocks the real user's clean
// IP), and each IP stays capped by LOGIN_MAX_ATTEMPTS. After EMAIL_FREE_ATTEMPTS failed attempts in a
// window, each further attempt from an IP that has itself failed for this
// email must wait 2^(n - free) seconds after the previous one, up to
// EMAIL_MAX_BACKOFF_S. An IP with no recent failures for the email is not
// throttled by this backoff, so an attacker cannot lock a user out of their
// own account; it still counts towards the per-IP limit.
// The row is keyed on (tenant, email) through the pseudo address '*:<tenantId>',
// so failures in one tenant never throttle the same email in another tenant.
const EMAIL_ROW_PREFIX = '*:'
const EMAIL_FREE_ATTEMPTS = 5
const EMAIL_MAX_BACKOFF_S = 15 * 60

function emailRowIp(tenantId: number): string {
  return `${EMAIL_ROW_PREFIX}${tenantId}`
}

/**
 * Key of the per-IP row: scoped to the tenant, so a successful login for the
 * same email in another tenant cannot reset this tenant's count.
 * 't<tenant>:<ip>' when it fits the 45-character column, else a hash of the ip.
 */
function ipRowKey(ip: string, tenantId: number): string {
  const key = `t${tenantId}:${ip}`
  if (key.length <= 45) return key
  return `t${tenantId}:#${createHash('sha256').update(ip).digest('hex')}`.slice(0, 45)
}

// Shared secret that the reverse proxy (Caddy in the pod) sends on every
// request it forwards. X-Forwarded-For is trusted only when this header
// matches. Being on loopback is not enough: every pod member and the published
// 127.0.0.1:14854 port reach the API from loopback.
const PROXY_SECRET_HEADER = 'x-kaizen-proxy'

function proxySecretMatches(sent: string | undefined): boolean {
  const secret = process.env.KAIZEN_PROXY_SECRET ?? ''
  if (secret.length < 16 || !sent) return false
  const a = Buffer.from(sent)
  const b = Buffer.from(secret)
  return a.length === b.length && timingSafeEqual(a, b)
}

/**
 * The client address used for rate limiting.
 * X-Forwarded-For is trusted only when the request carries the proxy secret
 * header (X-Kaizen-Proxy) that Caddy adds. Caddy replaces X-Forwarded-For with
 * the address it saw, and the right-most entry is the one it vouches for.
 * Without the secret the TCP peer address is used.
 */
export function getClientIp(
  headers: Record<string, string | undefined>,
  server: { requestIP?: (req: Request) => { address?: string } | null } | null | undefined,
  request: Request,
): string {
  const socketIp = server?.requestIP?.(request)?.address
  if (proxySecretMatches(headers[PROXY_SECRET_HEADER])) {
    const entries = headers['x-forwarded-for']?.split(',').map((e) => e.trim()).filter(Boolean) ?? []
    const forwarded = entries[entries.length - 1]
    if (forwarded && forwarded.length <= 45 && !forwarded.startsWith(EMAIL_ROW_PREFIX)) return forwarded
  }
  return socketIp || 'unknown'
}

/** Emails are compared trimmed and lower-cased everywhere (login, limiter). */
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase()
}

const EMAIL_SHAPE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

interface RateLimitKey {
  ip:       string
  email:    string
  tenantId: number
}

interface RateLimitVerdict {
  limited:           boolean
  retryAfterSeconds: number
  ipRowId:           number | null  // archived on successful login
  emailRowId:        number | null  // this attempt is taken back on successful login
}

/** Seconds a caller must wait after `attempts` failed attempts on one email (0 = none). */
export function emailBackoffSeconds(attempts: number): number {
  if (attempts < EMAIL_FREE_ATTEMPTS) return 0
  return Math.min(EMAIL_MAX_BACKOFF_S, 2 ** (attempts - EMAIL_FREE_ATTEMPTS + 1))
}

async function bumpAttempt(ip: string, email: string, tenantId: number): Promise<void> {
  // attempts and window are assigned before archived_at is cleared, so a
  // reused row still sees the previous archive flag and window.
  // Cap at MAX+1 for the per-IP row so a blocked caller stays blocked.
  const cap = ip.startsWith(EMAIL_ROW_PREFIX) ? 1_000_000 : LOGIN_MAX_ATTEMPTS + 1
  await db.execute(sql`
    INSERT INTO auth_attempts (ip_address, email, tenant_id, attempts)
    VALUES (${ip}, ${email}, ${tenantId}, 1)
    ON DUPLICATE KEY UPDATE
      attempts = IF(
        window_start_UTC <= DATE_SUB(UTC_TIMESTAMP(), INTERVAL 15 MINUTE) OR archived_at_UTC IS NOT NULL,
        1,
        LEAST(attempts + 1, ${cap})
      ),
      window_start_UTC = IF(
        window_start_UTC <= DATE_SUB(UTC_TIMESTAMP(), INTERVAL 15 MINUTE) OR archived_at_UTC IS NOT NULL,
        UTC_TIMESTAMP(),
        window_start_UTC
      ),
      last_attempt_at_UTC = UTC_TIMESTAMP(),
      tenant_id = ${tenantId},
      archived_at_UTC = NULL
  `)
}

async function attemptRow(ip: string, email: string, lock = false) {
  const query = db
    .select({
      id:            authAttempts.id,
      attempts:      authAttempts.attempts,
      windowStartAt: authAttempts.windowStartAt,
      lastAttemptAt: authAttempts.lastAttemptAt,
      archivedAt:    authAttempts.archivedAt,
    })
    .from(authAttempts)
    .where(and(eq(authAttempts.ipAddress, ip), eq(authAttempts.email, email)))
    .limit(1)
  const [row] = await (lock ? query.for('update') : query)
  return row
}

type AttemptRow = Awaited<ReturnType<typeof attemptRow>>

/** The row has a live window (not archived, not expired) with at least one attempt. */
function liveAttempts(row: AttemptRow, now: number): number {
  if (!row || row.archivedAt || now - row.windowStartAt.getTime() >= LOGIN_WINDOW_MS) return 0
  return row.attempts
}

// Records this login attempt and returns whether the caller is rate-limited.
// Persisted in the auth_attempts table so the limit survives restarts and
// is consistent across API replicas.
async function recordAndCheckRateLimit(key: RateLimitKey): Promise<RateLimitVerdict> {
  const email = normalizeEmail(key.email)
  const emailIp = emailRowIp(key.tenantId)

  return withTransaction(async () => {
    const ipKey = ipRowKey(key.ip, key.tenantId)
    // Make sure the email row exists before locking it: FOR UPDATE on a
    // missing key takes a gap lock, and two such transactions then deadlock
    // on their INSERTs. attempts = 0 counts nothing.
    await db.execute(sql`
      INSERT INTO auth_attempts (ip_address, email, tenant_id, attempts)
      VALUES (${emailIp}, ${email}, ${key.tenantId}, 0)
      ON DUPLICATE KEY UPDATE id = id
    `)
    // The email row lock serialises attempts on one (tenant, email).
    const emailRow = await attemptRow(emailIp, email, true)
    const ipBefore = await attemptRow(ipKey, email)
    const now = Date.now()

    // Per-email backoff, only for IPs that have already failed for this email.
    // Refuse without counting while the caller is still inside the wait, so
    // hammering does not extend the lock indefinitely.
    if (liveAttempts(ipBefore, now) > 0) {
      const wait = emailBackoffSeconds(liveAttempts(emailRow, now))
      const readyAt = (emailRow?.lastAttemptAt.getTime() ?? 0) + wait * 1000
      if (wait > 0 && now < readyAt) {
        return {
          limited:           true,
          retryAfterSeconds: Math.max(1, Math.ceil((readyAt - now) / 1000)),
          ipRowId:           null,
          emailRowId:        null,
        }
      }
    }

    await bumpAttempt(emailIp, email, key.tenantId)
    await bumpAttempt(ipKey, email, key.tenantId)

    const row = await attemptRow(ipKey, email)
    const emailAfter = await attemptRow(emailIp, email)

    const limited = (row?.attempts ?? 0) > LOGIN_MAX_ATTEMPTS
    const windowEndMs = (row?.windowStartAt?.getTime() ?? Date.now()) + LOGIN_WINDOW_MS
    return {
      limited,
      retryAfterSeconds: limited ? Math.max(1, Math.ceil((windowEndMs - Date.now()) / 1000)) : 0,
      ipRowId:    row?.id ?? null,
      emailRowId: emailAfter?.id ?? null,
    }
  })
}

// On successful login, soft-archive this IP's row so a future failed login
// does not see the prior count, and take this attempt back off the email row.
// The email row itself is kept: it holds the failures from other IPs, which
// must keep throttling those IPs.
async function clearRateLimitRows(limit: RateLimitVerdict): Promise<void> {
  if (limit.ipRowId !== null) {
    await db.update(authAttempts)
      .set({ archivedAt: new Date() })
      .where(and(eq(authAttempts.id, limit.ipRowId), isNull(authAttempts.archivedAt)))
  }
  if (limit.emailRowId !== null) {
    await db.update(authAttempts)
      .set({ attempts: sql`GREATEST(${authAttempts.attempts} - 1, 0)` })
      .where(and(eq(authAttempts.id, limit.emailRowId), isNull(authAttempts.archivedAt)))
  }
}

export const authRoutes = new Elysia({ prefix: '/auth' })

  // ─── POST /auth/login ────────────────────────────────────────────────────────
  .post('/login', async ({ body, headers, set, server, request }) => {
    const email = normalizeEmail(body.email)
    if (!EMAIL_SHAPE.test(email)) {
      set.status = 422
      return { success: false, error: { code: ERROR_CODE.VALIDATION_ERROR, message: 'email must be a valid address' } }
    }
    const limit = await recordAndCheckRateLimit({
      ip:       getClientIp(headers, server, request),
      email,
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

    const result = await login(email, body.password, body.tenantId)

    if (!result) {
      set.status = 401
      return {
        success: false,
        error: { code: ERROR_CODE.INVALID_CREDENTIALS, message: 'Invalid email, password, or tenant' },
      }
    }

    await clearRateLimitRows(limit)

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
      // Trimmed and lower-cased before use; shape checked after trimming.
      email:    t.String({ minLength: 3, maxLength: 255 }),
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
