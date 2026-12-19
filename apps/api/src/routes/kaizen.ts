import { Elysia, t } from 'elysia'
import { db, insertAndGetId, withTransaction } from '../lib/db'
import { writeAudit, buildDiff } from '../lib/audit'
import { authGuard, requireTenant, requireRole } from '../middleware/auth'
import { kaizenEvents, kaizenEventItems } from '@kaizen/db'
import { eq, and, desc, count, isNull } from 'drizzle-orm'
import { likeContains } from '../lib/search'
import { buildOrderBy, statusOrder, userNames } from '../lib/sort'
import { AUDIT_ACTION, ENTITY_TYPE, DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE, ROLE } from '@kaizen/shared'
import { isActiveTenantMember, isTenantArea, isTenantItem, isTenantTeam, statusForEntity, statusIdForCode } from '../lib/tenant-validation'
import { invalidDate, readDateOnly } from '../lib/dates'
import {
  emptyUpdate,
  guardedUpdate,
  hasUpdateFields,
  missingExpectedUpdatedAt,
  parseExpectedUpdatedAt,
  writeConflictResponse,
} from '../lib/concurrency'

function invalidDateRange() {
  return {
    success: false as const,
    error: { code: 'INVALID_DATE_RANGE' as const, message: 'End date must be on or after the start date' },
  }
}

export const kaizenRoutes = new Elysia({ prefix: '/kaizen-events' })
  .use(authGuard)

  // ─── GET /kaizen-events ───────────────────────────────────────────────────────
  .get('/', async ({ user, query }) => {
    const page     = Math.max(1, query.page     ?? 1)
    const pageSize = Math.min(MAX_PAGE_SIZE, Math.max(1, query.pageSize ?? DEFAULT_PAGE_SIZE))
    const offset   = (page - 1) * pageSize

    const conditions = [
      eq(kaizenEvents.tenantId, user.tenantId),
      isNull(kaizenEvents.archivedAt),
    ]
    if (query.statusId)   conditions.push(eq(kaizenEvents.statusId,   query.statusId))
    if (query.assignedTo) conditions.push(eq(kaizenEvents.assignedTo, query.assignedTo))
    if (query.areaId)     conditions.push(eq(kaizenEvents.areaId,     query.areaId))
    if (query.search?.trim()) conditions.push(likeContains(kaizenEvents.title, query.search.trim()))

    const where = and(...conditions)

    // Server-side sort over the whole result set; id keeps paging stable.
    const sortCols = {
      title:       () => [kaizenEvents.title],
      status:      () => [statusOrder(kaizenEvents.statusId)],
      facilitator: () => userNames(kaizenEvents.assignedTo),
      start:       () => [kaizenEvents.startDate],
      end:         () => [kaizenEvents.endDate],
    } as const
    const orderBy = query.sort
      ? buildOrderBy([...sortCols[query.sort]()], query.order, kaizenEvents.id)
      : [desc(kaizenEvents.startDate)]

    const [rows, [{ total }]] = await Promise.all([
      db.select().from(kaizenEvents).where(where).orderBy(...orderBy).limit(pageSize).offset(offset),
      db.select({ total: count() }).from(kaizenEvents).where(where),
    ])

    return {
      success: true,
      data: rows,
      pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) },
    }
  }, {
    query: t.Object({
      page:       t.Optional(t.Numeric()),
      pageSize:   t.Optional(t.Numeric()),
      statusId:   t.Optional(t.Numeric()),
      assignedTo: t.Optional(t.Numeric()),
      areaId:     t.Optional(t.Numeric()),
      search:     t.Optional(t.String()),
      sort:       t.Optional(t.Union([
        t.Literal('title'), t.Literal('status'), t.Literal('facilitator'), t.Literal('start'), t.Literal('end'),
      ])),
      order:      t.Optional(t.Union([t.Literal('asc'), t.Literal('desc')])),
    }),
    detail: { tags: ['kaizen'], summary: 'List kaizen events' },
  })

  // ─── GET /kaizen-events/:id ───────────────────────────────────────────────────
  .get('/:id', async ({ user, params, set }) => {
    const [row] = await db
      .select()
      .from(kaizenEvents)
      .where(and(eq(kaizenEvents.id, params.id), eq(kaizenEvents.tenantId, user.tenantId)))
      .limit(1)

    if (!row) {
      set.status = 404
      return { success: false, error: { code: 'NOT_FOUND', message: 'Kaizen event not found' } }
    }

    requireTenant(user, row.tenantId)

    // Fetch linked items
    const linkedItems = await db
      .select()
      .from(kaizenEventItems)
      .where(and(eq(kaizenEventItems.eventId, row.id), isNull(kaizenEventItems.archivedAt)))

    return { success: true, data: { ...row, linkedItems } }
  }, {
    params: t.Object({ id: t.Numeric() }),
    detail: { tags: ['kaizen'], summary: 'Get kaizen event with linked items' },
  })

  // ─── POST /kaizen-events ──────────────────────────────────────────────────────
  .post('/', async ({ user, body, set }) => {
    requireRole(user, ROLE.CONTRIBUTOR)

    if (!(await isActiveTenantMember(user.tenantId, body.assignedTo))) {
      set.status = 422
      return { success: false, error: { code: 'INVALID_ASSIGNEE', message: 'Assigned user is not an active member of this tenant' } }
    }

    if (body.areaId !== undefined && !(await isTenantArea(user.tenantId, body.areaId))) {
      set.status = 422
      return { success: false, error: { code: 'INVALID_AREA', message: 'Area not found in this tenant' } }
    }

    if (body.teamId !== undefined && !(await isTenantTeam(user.tenantId, body.teamId))) {
      set.status = 422
      return { success: false, error: { code: 'INVALID_TEAM', message: 'Team not found in this tenant' } }
    }

    // Kaizen events have no transition map; a new event defaults to Planned.
    let statusId: number
    if (body.statusId === undefined) {
      const plannedId = await statusIdForCode('planned', 'kaizen_event')
      if (plannedId === null) {
        set.status = 422
        return { success: false, error: { code: 'INVALID_STATUS', message: 'Kaizen event status "planned" is not configured' } }
      }
      statusId = plannedId
    } else {
      if (!(await statusForEntity(body.statusId, 'kaizen_event'))) {
        set.status = 422
        return { success: false, error: { code: 'INVALID_STATUS', message: 'Invalid kaizen event status' } }
      }
      statusId = body.statusId
    }

    let startDate: Date | undefined
    let endDate: Date | undefined
    if (body.startDate) {
      const parsed = readDateOnly(body.startDate)
      if (parsed === false) {
        set.status = 422
        return invalidDate('startDate')
      }
      startDate = parsed ?? undefined
    }
    if (body.endDate) {
      const parsed = readDateOnly(body.endDate)
      if (parsed === false) {
        set.status = 422
        return invalidDate('endDate')
      }
      endDate = parsed ?? undefined
    }
    if (startDate && endDate && endDate.getTime() < startDate.getTime()) {
      set.status = 422
      return invalidDateRange()
    }

    const id = await withTransaction(async () => {
      const id = await insertAndGetId(kaizenEvents, {
        tenantId:    user.tenantId,
        title:       body.title,
        description: body.description,
        areaId:      body.areaId,
        teamId:      body.teamId,
        statusId,
        assignedTo:  body.assignedTo,
        createdBy:   user.sub,
        startDate,
        endDate,
      })

      await writeAudit({
        tenantId:   user.tenantId,
        entityType: ENTITY_TYPE.KAIZEN_EVENT,
        entityId:   id,
        action:     AUDIT_ACTION.INSERT,
        actorId:    user.sub,
      })
      return id
    })

    const [created] = await db.select().from(kaizenEvents).where(eq(kaizenEvents.id, id)).limit(1)
    set.status = 201
    return { success: true, data: created }
  }, {
    body: t.Object({
      title:       t.String({ minLength: 3 }),
      statusId:    t.Optional(t.Number()),
      assignedTo:  t.Number(),
      description: t.Optional(t.String()),
      areaId:      t.Optional(t.Number()),
      teamId:      t.Optional(t.Number()),
      startDate:   t.Optional(t.String()),
      endDate:     t.Optional(t.String()),
    }),
    detail: { tags: ['kaizen'], summary: 'Create kaizen event (statusId defaults to Planned; endDate must not be before startDate)' },
  })

  // ─── PATCH /kaizen-events/:id ─────────────────────────────────────────────────
  .patch('/:id', async ({ user, params, body, set }) => {
    requireRole(user, ROLE.CONTRIBUTOR)
    if (!hasUpdateFields(body)) return emptyUpdate(set)
    const expected = parseExpectedUpdatedAt(body.expectedUpdatedAt)
    if (!expected) return missingExpectedUpdatedAt(set)
    const [existing] = await db
      .select()
      .from(kaizenEvents)
      .where(and(eq(kaizenEvents.id, params.id), eq(kaizenEvents.tenantId, user.tenantId)))
      .limit(1)

    if (!existing) {
      set.status = 404
      return { success: false, error: { code: 'NOT_FOUND', message: 'Kaizen event not found' } }
    }

    if (existing.archivedAt) {
      set.status = 409
      return { success: false, error: { code: 'ARCHIVED', message: 'Cannot update an archived event' } }
    }

    requireTenant(user, existing.tenantId)

    if (body.assignedTo !== undefined && !(await isActiveTenantMember(user.tenantId, body.assignedTo))) {
      set.status = 422
      return { success: false, error: { code: 'INVALID_ASSIGNEE', message: 'Assigned user is not an active member of this tenant' } }
    }

    if (typeof body.areaId === 'number' && !(await isTenantArea(user.tenantId, body.areaId))) {
      set.status = 422
      return { success: false, error: { code: 'INVALID_AREA', message: 'Area not found in this tenant' } }
    }

    if (typeof body.teamId === 'number' && !(await isTenantTeam(user.tenantId, body.teamId))) {
      set.status = 422
      return { success: false, error: { code: 'INVALID_TEAM', message: 'Team not found in this tenant' } }
    }

    if (body.statusId !== undefined && !(await statusForEntity(body.statusId, 'kaizen_event'))) {
      set.status = 422
      return { success: false, error: { code: 'INVALID_STATUS', message: 'Invalid kaizen event status' } }
    }

    const updates: Record<string, unknown> = { updatedBy: user.sub }
    if (body.title       !== undefined) updates.title       = body.title
    if (body.description !== undefined) updates.description = body.description
    if (body.areaId      !== undefined) updates.areaId      = body.areaId
    if (body.teamId      !== undefined) updates.teamId      = body.teamId
    if (body.statusId    !== undefined) updates.statusId    = body.statusId
    if (body.assignedTo  !== undefined) updates.assignedTo  = body.assignedTo
    if (body.startDate !== undefined) {
      const parsed = readDateOnly(body.startDate)
      if (parsed === false) {
        set.status = 422
        return invalidDate('startDate')
      }
      updates.startDate = parsed
    }
    if (body.endDate !== undefined) {
      const parsed = readDateOnly(body.endDate)
      if (parsed === false) {
        set.status = 422
        return invalidDate('endDate')
      }
      updates.endDate = parsed
    }
    {
      // Compare the dates the event will have after this update.
      const start = body.startDate !== undefined ? updates.startDate as Date | null : existing.startDate
      const end   = body.endDate   !== undefined ? updates.endDate   as Date | null : existing.endDate
      if (start && end && new Date(end).getTime() < new Date(start).getTime()) {
        set.status = 422
        return invalidDateRange()
      }
    }

    try {
      const updated = await guardedUpdate<typeof kaizenEvents.$inferSelect>({
        table:    kaizenEvents,
        id:       params.id,
        tenantId: user.tenantId,
        expected,
        label:    'Kaizen event',
        updates,
        audit: (before, values) => ({
          tenantId:   user.tenantId,
          entityType: ENTITY_TYPE.KAIZEN_EVENT,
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
      title:       t.String(),
      description: t.String(),
      areaId:      t.Union([t.Number(), t.Null()]),
      teamId:      t.Union([t.Number(), t.Null()]),
      statusId:    t.Number(),
      assignedTo:  t.Number(),
      startDate:   t.Union([t.String(), t.Null()]),
      endDate:     t.Union([t.String(), t.Null()]),
      expectedUpdatedAt: t.String(),
    })),
    detail: { tags: ['kaizen'], summary: 'Update kaizen event fields (requires expectedUpdatedAt; endDate must not be before startDate)' },
  })

  // ─── DELETE /kaizen-events/:id — soft archive ─────────────────────────────────
  .delete('/:id', async ({ user, params, set }) => {
    requireRole(user, ROLE.MANAGER)
    const [existing] = await db
      .select()
      .from(kaizenEvents)
      .where(and(eq(kaizenEvents.id, params.id), eq(kaizenEvents.tenantId, user.tenantId)))
      .limit(1)

    if (!existing) {
      set.status = 404
      return { success: false, error: { code: 'NOT_FOUND', message: 'Kaizen event not found' } }
    }

    requireTenant(user, existing.tenantId)

    if (existing.archivedAt) return { success: true, data: { message: 'Already archived' } }

    await withTransaction(async () => {
      await db.update(kaizenEvents)
        .set({ archivedAt: new Date(), archivedBy: user.sub })
        .where(eq(kaizenEvents.id, params.id))

      await writeAudit({
        tenantId:   user.tenantId,
        entityType: ENTITY_TYPE.KAIZEN_EVENT,
        entityId:   params.id,
        action:     AUDIT_ACTION.DELETE,
        actorId:    user.sub,
      })
    })

    return { success: true, data: { message: 'Kaizen event archived' } }
  }, {
    params: t.Object({ id: t.Numeric() }),
    detail: { tags: ['kaizen'], summary: 'Archive kaizen event (soft delete)' },
  })

  // ─── POST /kaizen-events/:id/items — link items to event ─────────────────────
  .post('/:id/items', async ({ user, params, body, set }) => {
    requireRole(user, ROLE.CONTRIBUTOR)
    const [existing] = await db
      .select({ id: kaizenEvents.id, archivedAt: kaizenEvents.archivedAt })
      .from(kaizenEvents)
      .where(and(eq(kaizenEvents.id, params.id), eq(kaizenEvents.tenantId, user.tenantId)))
      .limit(1)

    if (!existing) {
      set.status = 404
      return { success: false, error: { code: 'NOT_FOUND', message: 'Kaizen event not found' } }
    }

    if (existing.archivedAt) {
      set.status = 409
      return { success: false, error: { code: 'ARCHIVED', message: 'Cannot update an archived kaizen event' } }
    }

    for (const itemId of body.itemIds) {
      if (!(await isTenantItem(user.tenantId, itemId))) {
        set.status = 422
        return { success: false, error: { code: 'INVALID_ITEM', message: 'Item not found in this tenant' } }
      }
    }

    // Upsert-style: only consider active (non-archived) links when checking
    // for duplicates; archived links from a prior unlink are ignored.
    const added: number[] = []
    await withTransaction(async () => {
      for (const itemId of body.itemIds) {
        const [exists] = await db
          .select({ id: kaizenEventItems.id })
          .from(kaizenEventItems)
          .where(and(
            eq(kaizenEventItems.eventId, params.id),
            eq(kaizenEventItems.itemId, itemId),
            isNull(kaizenEventItems.archivedAt),
          ))
          .limit(1)
        if (!exists) {
          await db.insert(kaizenEventItems).values({ eventId: params.id, itemId })
          added.push(itemId)
        }
      }
      if (added.length > 0) {
        await writeAudit({
          tenantId:   user.tenantId,
          entityType: ENTITY_TYPE.KAIZEN_EVENT,
          entityId:   params.id,
          action:     AUDIT_ACTION.UPDATE,
          actorId:    user.sub,
          diff:       { linkedItems: [null, added] },
        })
      }
    })

    const linked = await db.select().from(kaizenEventItems)
      .where(and(eq(kaizenEventItems.eventId, params.id), isNull(kaizenEventItems.archivedAt)))
    return { success: true, data: linked }
  }, {
    params: t.Object({ id: t.Numeric() }),
    body: t.Object({
      itemIds: t.Array(t.Number(), { minItems: 1 }),
    }),
    detail: { tags: ['kaizen'], summary: 'Link items to a kaizen event' },
  })

  // ─── DELETE /kaizen-events/:id/items/:itemId — unlink item ───────────────────
  .delete('/:id/items/:itemId', async ({ user, params, set }) => {
    requireRole(user, ROLE.CONTRIBUTOR)
    const [existing] = await db
      .select({ id: kaizenEvents.id, archivedAt: kaizenEvents.archivedAt })
      .from(kaizenEvents)
      .where(and(eq(kaizenEvents.id, params.id), eq(kaizenEvents.tenantId, user.tenantId)))
      .limit(1)

    if (!existing) {
      set.status = 404
      return { success: false, error: { code: 'NOT_FOUND', message: 'Kaizen event not found' } }
    }

    if (existing.archivedAt) {
      set.status = 409
      return { success: false, error: { code: 'ARCHIVED', message: 'Cannot update an archived kaizen event' } }
    }

    // Soft-archive the link row(s) for this (event, item) pair
    await withTransaction(async () => {
      await db.update(kaizenEventItems)
        .set({ archivedAt: new Date(), archivedBy: user.sub })
        .where(and(
          eq(kaizenEventItems.eventId, params.id),
          eq(kaizenEventItems.itemId, params.itemId),
          isNull(kaizenEventItems.archivedAt),
        ))

      await writeAudit({
        tenantId:   user.tenantId,
        entityType: ENTITY_TYPE.KAIZEN_EVENT,
        entityId:   params.id,
        action:     AUDIT_ACTION.UPDATE,
        actorId:    user.sub,
        diff:       { unlinkedItem: [params.itemId, null] },
      })
    })

    return { success: true, data: { message: 'Item unlinked from event' } }
  }, {
    params: t.Object({ id: t.Numeric(), itemId: t.Numeric() }),
    detail: { tags: ['kaizen'], summary: 'Unlink item from kaizen event' },
  })
