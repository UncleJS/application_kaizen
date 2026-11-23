import { Elysia } from 'elysia'
import { swagger } from '@elysiajs/swagger'
import { cors } from '@elysiajs/cors'
import { authRoutes } from './routes/auth'
import { itemRoutes } from './routes/items'
import { lookupRoutes } from './routes/lookups'
import { dashboardRoutes } from './routes/dashboard'
import { actionRoutes } from './routes/actions'
import { rcaRoutes } from './routes/rca'
import { benefitRoutes } from './routes/benefits'
import { wasteRoutes } from './routes/waste'
import { kaizenRoutes } from './routes/kaizen'
import { a3Routes } from './routes/a3'
import { kpiRoutes } from './routes/kpi'
import { auditTemplateRoutes } from './routes/audit-template-routes'
import { auditRunRoutes } from './routes/audit-run-routes'
import { vsmRoutes } from './routes/vsm'
import { tenantRoutes, publicTenantRoutes } from './routes/tenants'
import { userRoutes } from './routes/users'
import { areasTeamsRoutes } from './routes/areas-teams'
import { lookupAdminRoutes } from './routes/lookup-admin'
import { uploadRoutes } from './routes/uploads'
import { readRequestToken, verifyToken } from './services/auth.service'
import { logger } from './lib/logger'
import { closePool, db } from './lib/db'
import { sql } from 'drizzle-orm'
import { ROLE } from '@kaizen/shared'

const PORT = Number(process.env.API_PORT ?? 14851)
const IS_PROD = process.env.NODE_ENV === 'production'

// ─── CORS allowlist — parsed & validated at boot ────────────────────────────
// Standard contract: explicit list of http(s) origins, never `*` (incompatible
// with credentials:true). An empty/misconfigured APP_URL is a hard failure so
// the misconfiguration is loud at boot rather than silent at runtime.
function parseAllowedOrigins(raw: string): string[] {
  const origins = raw.split(',').map(s => s.trim()).filter(Boolean)
  for (const origin of origins) {
    if (origin === '*' || origin.includes('*')) {
      throw new Error(`Invalid CORS origin '${origin}': wildcards are not permitted (credentials:true)`)
    }
    if (!origin.startsWith('http://') && !origin.startsWith('https://')) {
      throw new Error(`Invalid CORS origin '${origin}': must start with http:// or https://`)
    }
  }
  if (origins.length === 0) {
    throw new Error('No CORS origins configured. Set APP_URL to a comma-separated list of allowed http(s) origins.')
  }
  return origins
}

const ALLOWED_ORIGINS = parseAllowedOrigins(process.env.APP_URL ?? 'http://localhost:14850')

// X-Forwarded-For is honoured only with the proxy secret (see routes/auth.ts).
if (IS_PROD && (process.env.KAIZEN_PROXY_SECRET ?? '').length < 16) {
  logger.warn('KAIZEN_PROXY_SECRET is not set; login rate limits use the proxy address, not the client address')
}

const requestStarted = new WeakMap<Request, number>()

function logClaims(token: string | null): { userId?: number; tenantId?: number } {
  if (!token) return {}
  try {
    const part = token.split('.')[1]
    if (!part) return {}
    const json = JSON.parse(Buffer.from(part, 'base64url').toString()) as { sub?: number; tenantId?: number }
    return {
      userId:   typeof json.sub === 'number' ? json.sub : undefined,
      tenantId: typeof json.tenantId === 'number' ? json.tenantId : undefined,
    }
  } catch {
    return {}
  }
}

// ─── CSRF — state-changing requests must carry X-Requested-With: kaizen ────
// Browsers cannot add a custom header to a cross-site form post or a simple
// cross-origin fetch without a CORS preflight, and the preflight only passes
// for ALLOWED_ORIGINS. Applies to every POST/PUT/PATCH/DELETE, login and logout included.
export const CSRF_HEADER = 'x-requested-with'
export const CSRF_VALUE  = 'kaizen'
const STATE_CHANGING = new Set(['POST', 'PUT', 'PATCH', 'DELETE'])

const app = new Elysia()
  .onRequest(({ request, set }) => {
    requestStarted.set(request, Date.now())
    if (STATE_CHANGING.has(request.method) && request.headers.get(CSRF_HEADER) !== CSRF_VALUE) {
      set.status = 403
      return {
        success: false,
        error: { code: 'CSRF', message: `State-changing requests must send the header X-Requested-With: ${CSRF_VALUE}` },
      }
    }
  })
  .onAfterResponse(({ request, set }) => {
    const path = new URL(request.url).pathname
    if (path === '/health' || path === '/health/live') return
    const claims = logClaims(readRequestToken({
      authorization: request.headers.get('authorization') ?? undefined,
      cookie:        request.headers.get('cookie') ?? undefined,
    }))
    logger.info('http', {
      method:   request.method,
      path,
      status:   set.status ?? 200,
      duration: Date.now() - (requestStarted.get(request) ?? Date.now()),
      tenantId: claims.tenantId,
      userId:   claims.userId,
    })
  })
  // ─── Swagger / OpenAPI gate — in production, /docs* and /openapi.json
  //     require a valid admin Bearer token. Dev is open.
  .onBeforeHandle({ as: 'global' }, async ({ request, headers, set }) => {
    if (!IS_PROD) return
    const path = new URL(request.url).pathname
    if (!path.startsWith('/docs') && path !== '/openapi.json') return

    const token = readRequestToken(headers)
    if (!token) {
      set.status = 401
      return { success: false, error: { code: 'UNAUTHORIZED', message: 'Swagger requires admin authentication in production' } }
    }
    const payload = await verifyToken(token)
    if (!payload) {
      set.status = 401
      return { success: false, error: { code: 'UNAUTHORIZED', message: 'Invalid or expired token' } }
    }
    if (payload.roleCode !== ROLE.ADMIN && payload.roleCode !== ROLE.SUPER_ADMIN) {
      set.status = 403
      return { success: false, error: { code: 'FORBIDDEN', message: 'Admin role required for Swagger access' } }
    }
  })
  // ─── OpenAPI / Swagger — UI at /docs, spec served at /openapi.json
  //     (the plugin also exposes the spec at /docs/json for swagger-ui's own use).
  .use(swagger({
    path: '/docs',
    documentation: {
      info: {
        title:       'Kaizen API',
        version:     '1.0.0',
        description: 'Toyota Production System continuous improvement platform API',
        license: {
          name: 'CC BY-SA 4.0',
          url:  'https://creativecommons.org/licenses/by-sa/4.0/',
        },
      },
      tags: [
        { name: 'auth',      description: 'Authentication and session management' },
        { name: 'items',     description: 'Ideas, problems, and incidents' },
        { name: 'actions',   description: 'Action tracking' },
        { name: 'rca',       description: 'Root cause analysis' },
        { name: 'benefits',  description: 'Benefit measurement' },
        { name: 'waste',     description: 'Waste observations (Muda/Muri/Mura)' },
        { name: 'kaizen',    description: 'Kaizen events' },
        { name: 'a3',        description: 'A3 reports' },
        { name: 'kpi',       description: 'KPIs and entries' },
        { name: 'audit',     description: '5S audit templates and runs' },
        { name: 'vsm',       description: 'Value stream maps' },
        { name: 'dashboard', description: 'Overview and stats dashboards' },
        { name: 'lookups',   description: 'Lookup table data' },
        { name: 'areas',     description: 'Process areas management' },
        { name: 'teams',     description: 'Teams management' },
        { name: 'tenants',   description: 'Tenant management (super-admin)' },
        { name: 'users',     description: 'User management within a tenant (admin+)' },
      ],
      servers: [{ url: `http://localhost:${PORT}` }],
    },
  }))
  // ─── CORS ─────────────────────────────────────────────────────────────────
  // ALLOWED_ORIGINS is validated at boot — see parseAllowedOrigins above.
  .use(cors({
    origin:      ALLOWED_ORIGINS,
    credentials: true,
  }))
  // ─── Canonical OpenAPI spec endpoint (per project standard) ───────────────
  // The swagger plugin serves the spec at /docs/json; redirect /openapi.json
  // to that path so the canonical URL works without duplicating the document.
  .get('/openapi.json', ({ redirect }) => redirect('/docs/json', 302), {
    detail: { tags: ['openapi'], summary: 'OpenAPI spec (canonical alias for /docs/json)' },
  })
  // ─── Health check ─────────────────────────────────────────────────────────
  .get('/health', () => ({
    status:  'ok',
    service: 'kaizen-api',
    time:    new Date().toISOString(),
  }), {
    detail: { tags: ['health'], summary: 'Liveness alias' },
  })
  .get('/health/live', () => ({ status: 'ok', service: 'kaizen-api' }), {
    detail: { tags: ['health'], summary: 'Process is up' },
  })
  .get('/health/ready', async ({ set }) => {
    try {
      await db.execute(sql`SELECT 1`)
      return { status: 'ok', service: 'kaizen-api' }
    } catch {
      set.status = 503
      return { status: 'unavailable', service: 'kaizen-api' }
    }
  }, {
    detail: { tags: ['health'], summary: 'Database is reachable' },
  })
  // ─── Routes ───────────────────────────────────────────────────────────────
  .use(authRoutes)
  .use(itemRoutes)
  .use(lookupRoutes)
  .use(dashboardRoutes)
  .use(actionRoutes)
  .use(rcaRoutes)
  .use(benefitRoutes)
  .use(wasteRoutes)
  .use(kaizenRoutes)
  .use(a3Routes)
  .use(kpiRoutes)
  .use(auditTemplateRoutes)
  .use(auditRunRoutes)
  .use(vsmRoutes)
  .use(publicTenantRoutes)
  .use(tenantRoutes)
  .use(userRoutes)
  .use(areasTeamsRoutes)
  .use(lookupAdminRoutes)
  .use(uploadRoutes)
  // ─── 404 ──────────────────────────────────────────────────────────────────
  .onError(({ code, error, request }) => {
    if (code === 'NOT_FOUND') {
      return Response.json({ success: false, error: { code: 'NOT_FOUND', message: 'Route not found' } }, { status: 404 })
    }

    const err = error as Error & { status?: number; code?: string }
    const status = typeof err.status === 'number' ? err.status : undefined
    const requestId = crypto.randomUUID()

    if (code === 'VALIDATION') {
      return Response.json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: err.message || 'Request validation failed',
        },
      }, { status: 400 })
    }

    if (status && status >= 400 && status < 500) {
      const clientCode = status === 401
        ? 'UNAUTHORIZED'
        : status === 403
          ? 'FORBIDDEN'
          : status === 404
            ? 'NOT_FOUND'
            : 'REQUEST_ERROR'

      return Response.json({
        success: false,
        error: {
          code: clientCode,
          message: err.message || 'Request failed',
        },
      }, { status })
    }

    logger.error('api:error', {
      requestId,
      path:    request.url,
      method:  request.method,
      code,
      message: err.message,
      stack:   err.stack,
    })

    return Response.json({
      success: false,
      error: {
        code: 'INTERNAL',
        message: 'Internal server error',
        details: { requestId },
      },
    }, { status: 500 })
  })
  .listen(PORT)

async function shutdown(signal: string) {
  logger.info('kaizen-api shutting down', { signal })
  try {
    await app.stop()
  } catch (error) {
    logger.warn('kaizen-api stop failed', {
      error: error instanceof Error ? error.message : String(error),
    })
  }
  await closePool()
  process.exit(0)
}

process.on('SIGTERM', () => { void shutdown('SIGTERM') })
process.on('SIGINT', () => { void shutdown('SIGINT') })

logger.info('kaizen-api listening', {
  port:    PORT,
  docs:    `http://localhost:${PORT}/docs`,
  openapi: `http://localhost:${PORT}/openapi.json`,
  prod:    IS_PROD,
})

export type App = typeof app
