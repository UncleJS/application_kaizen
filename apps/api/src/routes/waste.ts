import { Elysia, t } from 'elysia'
import { db, insertAndGetId, withTransaction } from '../lib/db'
import { writeAudit, buildDiff } from '../lib/audit'
import { authGuard, requireTenant, requireRole } from '../middleware/auth'
import { wasteObservations, lkpWasteType } from '@kaizen/db'
import { eq, and, desc, count, isNull, sql } from 'drizzle-orm'
import { likeContains } from '../lib/search'
import { areaName, buildOrderBy, statusOrder } from '../lib/sort'
import { AUDIT_ACTION, ENTITY_TYPE, DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE, ROLE } from '@kaizen/shared'
import { isActiveTenantMember, isTenantArea, isTenantItem, isWasteTypeId, statusForEntity } from '../lib/tenant-validation'
import { parseTimestamp } from '../lib/dates'
import {
  emptyUpdate,
  guardedUpdate,
  hasUpdateFields,
  missingExpectedUpdatedAt,
  parseExpectedUpdatedAt,
  writeConflictResponse,
} from '../lib/concurrency'

export const wasteRoutes = new Elysia({ prefix: '/waste' })
  .use(authGuard)

  // ─── GET /waste ───────────────────────────────────────────────────────────────
  .get('/', async ({ user, query }) => {
    const page     = Math.max(1, query.page     ?? 1)
    const pageSize = Math.min(MAX_PAGE_SIZE, Math.max(1, query.pageSize ?? DEFAULT_PAGE_SIZE))
    const offset   = (page - 1) * pageSize

    const conditions = [
      eq(wasteObservations.tenantId, user.tenantId),
      isNull(wasteObservations.archivedAt),
    ]
    if (query.wasteTypeId) conditions.push(eq(wasteObservations.wasteTypeId, query.wasteTypeId))
    if (query.areaId)      conditions.push(eq(wasteObservations.areaId,      query.areaId))
    if (query.assignedTo)  conditions.push(eq(wasteObservations.assignedTo,  query.assignedTo))
    if (query.statusId)    conditions.push(eq(wasteObservations.statusId,    query.statusId))
    if (query.search?.trim()) conditions.push(likeContains(wasteObservations.description, query.search.trim()))

    const where = and(...conditions)

    // Server-side sort over the whole result set; id keeps paging stable.
    const wasteTypeCol = (col: typeof lkpWasteType.label | typeof lkpWasteType.threeM) =>
      sql`(SELECT ${col} FROM ${lkpWasteType} WHERE ${lkpWasteType.id} = ${wasteObservations.wasteTypeId})`
    const sortCols = {
      title:    () => [wasteObservations.description],
      type:     () => [wasteTypeCol(lkpWasteType.label)],
      category: () => [wasteTypeCol(lkpWasteType.threeM)],
      status:   () => [statusOrder(wasteObservations.statusId)],
      area:     () => [areaName(wasteObservations.areaId)],
      observed: () => [wasteObservations.observedAt],
    } as const
    const orderBy = query.sort
      ? buildOrderBy([...sortCols[query.sort]()], query.order, wasteObservations.id)
      : [desc(wasteObservations.observedAt)]

    const [rows, [{ total }]] = await Promise.all([
      db.select().from(wasteObservations).where(where).orderBy(...orderBy).limit(pageSize).offset(offset),
      db.select({ total: count() }).from(wasteObservations).where(where),
    ])

    return {
      success: true,
      data: rows,
      pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) },
    }
  }, {
    query: t.Object({
      page:        t.Optional(t.Numeric()),
      pageSize:    t.Optional(t.Numeric()),
      wasteTypeId: t.Optional(t.Numeric()),
      areaId:      t.Optional(t.Numeric()),
      assignedTo:  t.Optional(t.Numeric()),
      statusId:    t.Optional(t.Numeric()),
      search:      t.Optional(t.String()),
      sort:     t.Optional(t.Union([
        t.Literal('title'), t.Literal('type'), t.Literal('category'), t.Literal('status'), t.Literal('area'), t.Literal('observed'),
      ])),
      order:    t.Optional(t.Union([t.Literal('asc'), t.Literal('desc')])),
    }),
    detail: { tags: ['waste'], summary: 'List waste observations' },
  })

  // ─── GET /waste/:id ───────────────────────────────────────────────────────────
  .get('/:id', async ({ user, params, set }) => {
    const [row] = await db
      .select()
      .from(wasteObservations)
      .where(and(eq(wasteObservations.id, params.id), eq(wasteObservations.tenantId, user.tenantId)))
      .limit(1)

    if (!row) {
      set.status = 404
      return { success: false, error: { code: 'NOT_FOUND', message: 'Waste observation not found' } }
    }

    requireTenant(user, row.tenantId)

    return { success: true, data: row }
  }, {
    params: t.Object({ id: t.Numeric() }),
    detail: { tags: ['waste'], summary: 'Get waste observation by ID' },
  })

  // ─── POST /waste ──────────────────────────────────────────────────────────────
  .post('/', async ({ user, body, set }) => {
    requireRole(user, ROLE.CONTRIBUTOR)

    if (!(await isWasteTypeId(body.wasteTypeId))) {
      set.status = 422
      return { success: false, error: { code: 'INVALID_WASTE_TYPE', message: 'Invalid waste type' } }
    }

    if (!(await isActiveTenantMember(user.tenantId, body.assignedTo))) {
      set.status = 422
      return { success: false, error: { code: 'INVALID_ASSIGNEE', message: 'Assigned user is not an active member of this tenant' } }
    }

    if (body.areaId !== undefined && !(await isTenantArea(user.tenantId, body.areaId))) {
      set.status = 422
      return { success: false, error: { code: 'INVALID_AREA', message: 'Area not found in this tenant' } }
    }

    if (body.linkedItemId !== undefined && !(await isTenantItem(user.tenantId, body.linkedItemId))) {
      set.status = 422
      return { success: false, error: { code: 'INVALID_ITEM', message: 'Item not found in this tenant' } }
    }

    if (!(await statusForEntity(body.statusId, 'item'))) {
      set.status = 422
      return { success: false, error: { code: 'INVALID_STATUS', message: 'Invalid waste status' } }
    }

    let observedAt = new Date()
    if (body.observedAt) {
      const parsed = parseTimestamp(body.observedAt)
      if (!parsed) {
        set.status = 422
        return { success: false, error: { code: 'INVALID_DATE', message: 'observedAt must be yyyy-MM-dd, yyyy-MM-dd HH:mm:ss (UTC) or ISO 8601' } }
      }
      observedAt = parsed
    }

    const id = await withTransaction(async () => {
      const id = await insertAndGetId(wasteObservations, {
        tenantId:     user.tenantId,
        wasteTypeId:  body.wasteTypeId,
        areaId:       body.areaId,
        description:  body.description,
        statusId:     body.statusId,
        linkedItemId: body.linkedItemId,
        assignedTo:   body.assignedTo,
        createdBy:    user.sub,
        observedAt,
      })

      await writeAudit({
        tenantId:   user.tenantId,
        entityType: ENTITY_TYPE.WASTE_OBSERVATION,
        entityId:   id,
        action:     AUDIT_ACTION.INSERT,
        actorId:    user.sub,
      })
      return id
    })

    const [created] = await db.select().from(wasteObservations).where(eq(wasteObservations.id, id)).limit(1)
    set.status = 201
    return { success: true, data: created }
  }, {
    body: t.Object({
      wasteTypeId:  t.Number(),
      description:  t.String({ minLength: 5 }),
      statusId:     t.Number(),
      assignedTo:   t.Number(),
      areaId:       t.Optional(t.Number()),
      linkedItemId: t.Optional(t.Number()),
      observedAt:   t.Optional(t.String()),
    }),
    detail: { tags: ['waste'], summary: 'Record a new waste observation (Muda/Muri/Mura)' },
  })

  // ─── PATCH /waste/:id ─────────────────────────────────────────────────────────
  .patch('/:id', async ({ user, params, body, set }) => {
    requireRole(user, ROLE.CONTRIBUTOR)
    if (!hasUpdateFields(body)) return emptyUpdate(set)
    const expected = parseExpectedUpdatedAt(body.expectedUpdatedAt)
    if (!expected) return missingExpectedUpdatedAt(set)
    const [existing] = await db
      .select()
      .from(wasteObservations)
      .where(and(eq(wasteObservations.id, params.id), eq(wasteObservations.tenantId, user.tenantId)))
      .limit(1)

    if (!existing) {
      set.status = 404
      return { success: false, error: { code: 'NOT_FOUND', message: 'Waste observation not found' } }
    }

    if (existing.archivedAt) {
      set.status = 409
      return { success: false, error: { code: 'ARCHIVED', message: 'Cannot update an archived observation' } }
    }

    requireTenant(user, existing.tenantId)

    if (body.assignedTo !== undefined && !(await isActiveTenantMember(user.tenantId, body.assignedTo))) {
      set.status = 422
      return { success: false, error: { code: 'INVALID_ASSIGNEE', message: 'Assigned user is not an active member of this tenant' } }
    }

    // areaId: null clears the area.
    if (typeof body.areaId === 'number' && !(await isTenantArea(user.tenantId, body.areaId))) {
      set.status = 422
      return { success: false, error: { code: 'INVALID_AREA', message: 'Area not found in this tenant' } }
    }

    if (body.linkedItemId !== undefined && !(await isTenantItem(user.tenantId, body.linkedItemId))) {
      set.status = 422
      return { success: false, error: { code: 'INVALID_ITEM', message: 'Item not found in this tenant' } }
    }

    if (body.wasteTypeId !== undefined && !(await isWasteTypeId(body.wasteTypeId))) {
      set.status = 422
      return { success: false, error: { code: 'INVALID_WASTE_TYPE', message: 'Invalid waste type' } }
    }

    if (body.statusId !== undefined && !(await statusForEntity(body.statusId, 'item'))) {
      set.status = 422
      return { success: false, error: { code: 'INVALID_STATUS', message: 'Invalid waste status' } }
    }

    const updates: Record<string, unknown> = { updatedBy: user.sub }
    if (body.description  !== undefined) updates.description  = body.description
    if (body.statusId     !== undefined) updates.statusId     = body.statusId
    if (body.assignedTo   !== undefined) updates.assignedTo   = body.assignedTo
    if (body.areaId       !== undefined) updates.areaId       = body.areaId
    if (body.linkedItemId !== undefined) updates.linkedItemId = body.linkedItemId
    if (body.wasteTypeId  !== undefined) updates.wasteTypeId  = body.wasteTypeId
    if (body.observedAt !== undefined) {
      const parsed = parseTimestamp(body.observedAt)
      if (!parsed) {
        set.status = 422
        return { success: false, error: { code: 'INVALID_DATE', message: 'observedAt must be yyyy-MM-dd, yyyy-MM-dd HH:mm:ss (UTC) or ISO 8601' } }
      }
      updates.observedAt = parsed
    }

    try {
      const updated = await guardedUpdate<typeof wasteObservations.$inferSelect>({
        table:    wasteObservations,
        id:       params.id,
        tenantId: user.tenantId,
        expected,
        label:    'Waste observation',
        updates,
        audit: (before, values) => ({
          tenantId:   user.tenantId,
          entityType: ENTITY_TYPE.WASTE_OBSERVATION,
          entityId:   params.id,
          action:     AUDIT_ACTION.UPDATE,
          actorId:    user.sub,
          diff:       buildDiff(before as any, values),
        }),
      })
      return { success: true, data: updated }
    } catch (err) {
      return writeConflictResponse(err, set)
    }
  }, {
    params: t.Object({ id: t.Numeric() }),
    body: t.Partial(t.Object({
      description:  t.String(),
      statusId:     t.Number(),
      assignedTo:   t.Number(),
      areaId:       t.Union([t.Number(), t.Null()]),
      linkedItemId: t.Number(),
      wasteTypeId:  t.Number(),
      observedAt:   t.String(),
      expectedUpdatedAt: t.String(),
    })),
    detail: { tags: ['waste'], summary: 'Update waste observation fields (requires expectedUpdatedAt)' },
  })

  // ─── DELETE /waste/:id — soft archive ────────────────────────────────────────
  .delete('/:id', async ({ user, params, set }) => {
    requireRole(user, ROLE.MANAGER)
    const [existing] = await db
      .select()
      .from(wasteObservations)
      .where(and(eq(wasteObservations.id, params.id), eq(wasteObservations.tenantId, user.tenantId)))
      .limit(1)

    if (!existing) {
      set.status = 404
      return { success: false, error: { code: 'NOT_FOUND', message: 'Waste observation not found' } }
    }

    requireTenant(user, existing.tenantId)

    if (existing.archivedAt) return { success: true, data: { message: 'Already archived' } }

    await withTransaction(async () => {
      await db.update(wasteObservations)
        .set({ archivedAt: new Date(), archivedBy: user.sub })
        .where(eq(wasteObservations.id, params.id))

      await writeAudit({
        tenantId:   user.tenantId,
        entityType: ENTITY_TYPE.WASTE_OBSERVATION,
        entityId:   params.id,
        action:     AUDIT_ACTION.DELETE,
        actorId:    user.sub,
      })
    })

    return { success: true, data: { message: 'Waste observation archived' } }
  }, {
    params: t.Object({ id: t.Numeric() }),
    detail: { tags: ['waste'], summary: 'Archive waste observation (soft delete)' },
  })
