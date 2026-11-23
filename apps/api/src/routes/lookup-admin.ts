import { Elysia, t } from 'elysia'
import { db, insertAndGetId, withTransaction } from '../lib/db'
import { authGuard, requireRole } from '../middleware/auth'
import {
  lkpItemType, lkpCategory, lkpPriority, lkpImpact, lkpLikelihood,
  lkpBenefitType, lkpWasteType,
} from '@kaizen/db'
import { and, eq, isNull, or } from 'drizzle-orm'
import { AUDIT_ACTION, ENTITY_TYPE, ROLE } from '@kaizen/shared'
import { writeAudit, buildDiff } from '../lib/audit'
import { emptyUpdate } from '../lib/concurrency'

type LookupTable = {
  id: any
  tenantId: any
  code: any
  label: any
  sortOrder: any
  isActive: any
  isSystem: any
}

// Maps, not plain objects: a route param such as 'constructor' or
// '__proto__' must not resolve to an Object.prototype member.
const TABLES = new Map<string, LookupTable>([
  ['item-types',    lkpItemType as unknown as LookupTable],
  ['categories',    lkpCategory as unknown as LookupTable],
  ['benefit-types', lkpBenefitType as unknown as LookupTable],
])

const GLOBAL_TABLES = new Map<string, typeof lkpPriority | typeof lkpImpact | typeof lkpLikelihood | typeof lkpWasteType>([
  ['priorities',  lkpPriority],
  ['impacts',     lkpImpact],
  ['likelihoods', lkpLikelihood],
  ['waste-types', lkpWasteType],
])

function lookupAudit(
  tenantId: number,
  actorId: number,
  tableName: string,
  id: number,
  action: (typeof AUDIT_ACTION)[keyof typeof AUDIT_ACTION],
  diff?: Record<string, unknown>,
) {
  return writeAudit({
    tenantId, entityType: ENTITY_TYPE.LOOKUP, entityId: id, action, actorId,
    diff: { table: tableName, ...(diff ?? {}) },
  })
}

function systemLookup(set: { status?: number | string }) {
  set.status = 422
  return { success: false, error: { code: 'SYSTEM_LOOKUP', message: 'This lookup is system-managed' } }
}

function tableOrNull(name: string): LookupTable | null {
  return TABLES.get(name) ?? null
}

export const lookupAdminRoutes = new Elysia({ prefix: '/lookups' })
  .use(authGuard)

  .get('/manage/:table', async ({ user, params, set }) => {
    requireRole(user, ROLE.ADMIN)
    const globalTable = GLOBAL_TABLES.get(params.table)
    if (globalTable) {
      const table = globalTable as typeof lkpPriority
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
    if (GLOBAL_TABLES.has(params.table)) return systemLookup(set)
    const table = tableOrNull(params.table)
    if (!table) {
      set.status = 404
      return { success: false, error: { code: 'NOT_FOUND', message: 'Unknown lookup table' } }
    }
    const code = body.code.trim().toLowerCase().replace(/\s+/g, '_')
    const [taken] = await db
      .select({ id: table.id })
      .from(table as any)
      .where(and(eq(table.tenantId, user.tenantId), eq(table.code, code)))
      .limit(1)
    if (taken) {
      set.status = 409
      return { success: false, error: { code: 'CODE_EXISTS', message: 'That code already exists in this workspace' } }
    }
    try {
      const id = await withTransaction(async () => {
        const id = await insertAndGetId(table as any, {
          tenantId:  user.tenantId,
          code,
          label:     body.label,
          sortOrder: body.sortOrder ?? 0,
          isActive:  true,
          isSystem:  false,
        })
        await lookupAudit(user.tenantId, user.sub, params.table, id, AUDIT_ACTION.INSERT)
        return id
      })
      set.status = 201
      return { success: true, data: { id } }
    } catch (err) {
      const row = err as { errno?: number; code?: string; cause?: { errno?: number; code?: string } }
      const dup = row?.errno === 1062 || row?.code === 'ER_DUP_ENTRY'
        || row?.cause?.errno === 1062 || row?.cause?.code === 'ER_DUP_ENTRY'
      if (dup) {
        set.status = 409
        return { success: false, error: { code: 'CODE_EXISTS', message: 'That code already exists in this workspace' } }
      }
      throw err
    }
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
    if (GLOBAL_TABLES.has(params.table)) return systemLookup(set)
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
    if (Object.keys(updates).length === 0) return emptyUpdate(set)
    await withTransaction(async () => {
      await db.update(table as any).set(updates).where(and(eq(table.id, params.id), eq(table.tenantId, user.tenantId)))
      await lookupAudit(user.tenantId, user.sub, params.table, params.id, AUDIT_ACTION.UPDATE, buildDiff(row as any, updates))
    })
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
    if (GLOBAL_TABLES.has(params.table)) return systemLookup(set)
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
    await withTransaction(async () => {
      await db.update(table as any).set({ isActive: false }).where(and(eq(table.id, params.id), eq(table.tenantId, user.tenantId)))
      await lookupAudit(user.tenantId, user.sub, params.table, params.id, AUDIT_ACTION.DELETE, { isActive: [row.isActive, false] })
    })
    return { success: true, data: { message: 'Archived' } }
  }, {
    params: t.Object({ table: t.String(), id: t.Numeric() }),
    detail: { tags: ['lookups'], summary: 'Deactivate a tenant lookup row' },
  })
