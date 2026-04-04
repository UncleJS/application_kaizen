import { Elysia, t } from 'elysia'
import { login, verifyToken, revokeToken } from '../services/auth.service'

export const authRoutes = new Elysia({ prefix: '/auth' })

  // ─── POST /auth/login ────────────────────────────────────────────────────────
  .post('/login', async ({ body, set }) => {
    const result = await login(body.email, body.password, body.tenantId)

    if (!result) {
      set.status = 401
      return {
        success: false,
        error: { code: 'INVALID_CREDENTIALS', message: 'Invalid email, password, or tenant' },
      }
    }

    return {
      success: true,
      data: {
        token: result.token,
        user:  result.user,
        expiresIn: Number(process.env.JWT_EXPIRES_IN_SECONDS ?? 28800),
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
      description: 'Returns a signed JWT on success. Include as `Authorization: Bearer <token>` on all subsequent requests.',
    },
  })

  // ─── POST /auth/logout ───────────────────────────────────────────────────────
  // Revokes current JWT by jti denylist entry.
  .post('/logout', async ({ headers, set }) => {
    const authHeader = headers.authorization
    if (!authHeader?.startsWith('Bearer ')) {
      set.status = 401
      return { success: false, error: { code: 'UNAUTHORIZED', message: 'Missing Bearer token' } }
    }

    const token = authHeader.slice(7)
    const payload = await verifyToken(token, { ignoreRevoked: true })
    if (!payload) {
      set.status = 401
      return { success: false, error: { code: 'UNAUTHORIZED', message: 'Invalid or expired token' } }
    }

    await revokeToken(payload)

    return { success: true, data: { message: 'Logged out. Token revoked.' } }
  }, {
    detail: {
      tags:    ['auth'],
      summary: 'Logout and revoke current JWT',
    },
  })

  // ─── GET /auth/me ────────────────────────────────────────────────────────────
  .get('/me', async ({ headers, set }) => {
    const authHeader = headers.authorization
    if (!authHeader?.startsWith('Bearer ')) {
      set.status = 401
      return { success: false, error: { code: 'UNAUTHORIZED', message: 'Missing Bearer token' } }
    }

    const token   = authHeader.slice(7)
    const payload = await verifyToken(token)

    if (!payload) {
      set.status = 401
      return { success: false, error: { code: 'UNAUTHORIZED', message: 'Invalid or expired token' } }
    }

    return {
      success: true,
      data: {
        sub:          payload.sub,
        email:        payload.email,
        tenantId:     payload.tenantId,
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
