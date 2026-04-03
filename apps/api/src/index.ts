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
import { auditChecklistRoutes } from './routes/audit-checklists'
import { vsmRoutes } from './routes/vsm'
import { tenantRoutes, publicTenantRoutes } from './routes/tenants'
import { userRoutes } from './routes/users'
import { areasTeamsRoutes } from './routes/areas-teams'

const PORT = Number(process.env.API_PORT ?? 14851)

const app = new Elysia()
  // ─── OpenAPI / Swagger — always on at /docs ────────────────────────────────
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
  // APP_URL may be a comma-separated list of allowed origins (dev + prod ports)
  .use(cors({
    origin: (process.env.APP_URL ?? 'http://localhost:14850')
      .split(',')
      .map(s => s.trim()),
    credentials: true,
  }))
  // ─── Health check ─────────────────────────────────────────────────────────
  .get('/health', () => ({
    status:  'ok',
    service: 'kaizen-api',
    time:    new Date().toISOString(),
  }), {
    detail: { tags: ['health'], summary: 'Health check' },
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
  .use(auditChecklistRoutes)
  .use(vsmRoutes)
  .use(publicTenantRoutes)
  .use(tenantRoutes)
  .use(userRoutes)
  .use(areasTeamsRoutes)
  // ─── 404 ──────────────────────────────────────────────────────────────────
  .onError(({ code, error }) => {
    if (code === 'NOT_FOUND') {
      return Response.json({ success: false, error: { code: 'NOT_FOUND', message: 'Route not found' } }, { status: 404 })
    }
    console.error(error)
    return Response.json({ success: false, error: { code: 'INTERNAL', message: 'Internal server error' } }, { status: 500 })
  })
  .listen(PORT)

console.log(`🚀 Kaizen API running at http://localhost:${PORT}`)
console.log(`📖 Swagger docs at     http://localhost:${PORT}/docs`)
console.log(`📄 OpenAPI JSON at     http://localhost:${PORT}/docs/json`)

export type App = typeof app
