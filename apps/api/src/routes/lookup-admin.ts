import { Elysia, t } from 'elysia'
import { db, insertAndGetId, withTransaction } from '../lib/db'
import { authGuard, requireRole } from '../middleware/auth'
import {
  lkpItemType, lkpCategory, lkpPriority, lkpImpact, lkpLikelihood,
  lkpBenefitType, lkpWasteType,
} from '@kaizen/db'
import { and, eq, isNull, or } from 'drizzle-orm'
import { ROLE } from '@kaizen/shared'

type LookupTable = {
  id: any
  tenantId: any
  code: any
  label: any
  sortOrder: any
  isActive: any
  isSystem: any
}

const TABLES: Record<string, LookupTable> = {
  'item-types':    lkpItemType as unknown as LookupTable,
  'categories':    lkpCategory as unknown as LookupTable,
  'benefit-types': lkpBenefitType as unknown as LookupTable,
}

const GLOBAL_TABLES = {
  priorities:    lkpPriority,
  impacts:       lkpImpact,
  likelihoods:   lkpLikelihood,
  'waste-types': lkpWasteType,
}

function systemLookup(set: { status?: number | string }) {
  set.status = 422
  return { success: false, error: { code: 'SYSTEM_LOOKUP', message: 'This lookup is system-managed' } }
}

function tableOrNull(name: string): LookupTable | null {
  return TABLES[name] ?? null
}

export const lookupAdminRoutes = new Elysia({ prefix: '/lookups' })
  .use(authGuard)

  .get('/manage/:table', async ({ user, params, set }) => {
    requireRole(user, ROLE.ADMIN)
    if (params.table in GLOBAL_TABLES) {
      const table = GLOBAL_TABLES[params.table as keyof typeof GLOBAL_TABLES]
      const data = await db.select().from(table).orderBy(table.sortOrder)
      return { success: true, data }
    }
    const table = tableOrNull(params.table)
    if (!table) {
      set.status = 404
      return { success: false, error: { code: 'NOT_FOUND', message: 'Unknown lookup table' } }
    }
    const scoped = or(isNull(table.tenantId), eq(table.tenantId, user.tenantId))
    const rows = db.select().from(table as any)
    const data = user.roleCode === ROLE.SUPER_ADMIN
      ? await rows.orderBy(table.sortOrder)
      : await rows.where(scoped).orderBy(table.sortOrder)
    return { success: true, data }
  }, { detail: { tags: ['lookups'], summary: 'List lookup rows for admin, including inactive' } })

  .post('/manage/:table', async ({ user, params, body, set }) => {
    requireRole(user, ROLE.ADMIN)
    if (params.table in GLOBAL_TABLES) return systemLookup(set)
    const table = tableOrNull(params.table)
    if (!table) {
      set.status = 404
      return { success: false, error: { code: 'NOT_FOUND', message: 'Unknown lookup table' } }
    }
    const code = body.code.trim().toLowerCase().replace(/\s+/g, '_')
    const id = await withTransaction(async () => insertAndGetId(table as any, {
      tenantId:  user.tenantId,
      code,
      label:     body.label,
      sortOrder: body.sortOrder ?? 0,
      isActive:  true,
      isSystem:  false,
    }))
    set.status = 201
    return { success: true, data: { id } }
  }, {
    body: t.Object({
      code:      t.String({ minLength: 1 }),
      label:     t.String({ minLength: 1 }),
      sortOrder: t.Optional(t.Number()),
    }),
    detail: { tags: ['lookups'], summary: 'Create a tenant lookup row (admin+)' },
  })

  .patch('/manage/:table/:id', async ({ user, params, body, set }) => {
    requireRole(user, ROLE.ADMIN)
    if (params.table in GLOBAL_TABLES) return systemLookup(set)
    const table = tableOrNull(params.table)
    if (!table) {
      set.status = 404
      return { success: false, error: { code: 'NOT_FOUND', message: 'Unknown lookup table' } }
    }
    const [row] = await db.select().from(table as any).where(eq(table.id, params.id)).limit(1)
    if (!row) {
      set.status = 404
      return { success: false, error: { code: 'NOT_FOUND', message: 'Lookup row not found' } }
    }
    if (row.isSystem || row.tenantId == null || row.tenantId !== user.tenantId) {
      set.status = 403
      return { success: false, error: { code: 'FORBIDDEN', message: 'System lookup rows cannot be edited' } }
    }
    const updates: Record<string, unknown> = {}
    if (body.label !== undefined) updates.label = body.label
    if (body.sortOrder !== undefined) updates.sortOrder = body.sortOrder
    if (body.isActive !== undefined) updates.isActive = body.isActive
    if (Object.keys(updates).length > 0) {
      await db.update(table as any).set(updates).where(and(eq(table.id, params.id), eq(table.tenantId, user.tenantId)))
    }
    return { success: true, data: { message: 'Updated' } }
  }, {
    params: t.Object({ table: t.String(), id: t.Numeric() }),
    body: t.Partial(t.Object({
      label:     t.String({ minLength: 1 }),
      sortOrder: t.Number(),
      isActive:  t.Boolean(),
    })),
    detail: { tags: ['lookups'], summary: 'Update a tenant lookup row' },
  })

  .delete('/manage/:table/:id', async ({ user, params, set }) => {
    requireRole(user, ROLE.ADMIN)
    if (params.table in GLOBAL_TABLES) return systemLookup(set)
    const table = tableOrNull(params.table)
    if (!table) {
      set.status = 404
      return { success: false, error: { code: 'NOT_FOUND', message: 'Unknown lookup table' } }
    }
    const [row] = await db.select().from(table as any).where(eq(table.id, params.id)).limit(1)
    if (!row) {
      set.status = 404
      return { success: false, error: { code: 'NOT_FOUND', message: 'Lookup row not found' } }
    }
    if (row.isSystem || row.tenantId == null || row.tenantId !== user.tenantId) {
      set.status = 403
      return { success: false, error: { code: 'FORBIDDEN', message: 'System lookup rows cannot be archived' } }
    }
    await db.update(table as any).set({ isActive: false }).where(eq(table.id, params.id))
    return { success: true, data: { message: 'Archived' } }
  }, {
    params: t.Object({ table: t.String(), id: t.Numeric() }),
    detail: { tags: ['lookups'], summary: 'Deactivate a tenant lookup row' },
  })
