import { Elysia, t } from 'elysia'
import { db, insertAndGetId, withTransaction } from '../lib/db'
import { writeAudit, buildDiff } from '../lib/audit'
import { authGuard, requireTenant, requireRole } from '../middleware/auth'
import { rca, rcaWhys, rcaContributors, lkpRcaMethod } from '@kaizen/db'
import { eq, and, desc, count, isNull, or, sql } from 'drizzle-orm'
import { likeContains } from '../lib/search'
import { buildOrderBy, statusOrder } from '../lib/sort'
import { AUDIT_ACTION, ENTITY_TYPE, DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE, RCA_INITIAL_STATUSES, RCA_MANAGER_STATUSES, RCA_STATUS_TRANSITIONS, ROLE } from '@kaizen/shared'
import {
  emptyUpdate,
  guardedUpdate,
  hasUpdateFields,
  lockForWrite,
  missingExpectedUpdatedAt,
  nextUpdatedAt,
  parseExpectedUpdatedAt,
  staleStatus,
  writeConflictResponse,
} from '../lib/concurrency'
import { rcaLifecycle, transitionError } from '../lib/status'
import { isActiveTenantMember, isRcaCategoryId, isRcaMethodId, isTenantItem, statusForEntity, statusIdForCode } from '../lib/tenant-validation'

export const rcaRoutes = new Elysia({ prefix: '/rca' })
  .use(authGuard)

  // ─── GET /rca ─────────────────────────────────────────────────────────────────
  .get('/', async ({ user, query }) => {
    const page     = Math.max(1, query.page     ?? 1)
    const pageSize = Math.min(MAX_PAGE_SIZE, Math.max(1, query.pageSize ?? DEFAULT_PAGE_SIZE))
    const offset   = (page - 1) * pageSize

    const conditions = [
      eq(rca.tenantId, user.tenantId),
      isNull(rca.archivedAt),
    ]
    if (query.itemId) conditions.push(eq(rca.itemId, query.itemId))
    if (query.search?.trim()) {
      const term = query.search.trim()
      const match = or(likeContains(rca.name, term), likeContains(rca.problemStatement, term))
      if (match) conditions.push(match)
    }

    const where = and(...conditions)

    // Server-side sort over the whole result set; id keeps paging stable.
    const sortCols = {
      id:      () => [rca.id],
      item:    () => [rca.itemId],
      method:  () => [sql`(SELECT ${lkpRcaMethod.sortOrder} FROM ${lkpRcaMethod} WHERE ${lkpRcaMethod.id} = ${rca.methodId})`],
      status:  () => [statusOrder(rca.statusId)],
      created: () => [rca.createdAt],
    } as const
    const orderBy = query.sort
      ? buildOrderBy([...sortCols[query.sort]()], query.order, rca.id)
      : [desc(rca.createdAt)]

    const [rows, [{ total }]] = await Promise.all([
      db.select().from(rca).where(where).orderBy(...orderBy).limit(pageSize).offset(offset),
      db.select({ total: count() }).from(rca).where(where),
    ])

    return {
      success: true,
      data: rows,
      pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) },
    }
  }, {
    query: t.Object({
      page:     t.Optional(t.Numeric()),
      pageSize: t.Optional(t.Numeric()),
      itemId:   t.Optional(t.Numeric()),
      search:   t.Optional(t.String()),
      sort:     t.Optional(t.Union([
        t.Literal('id'), t.Literal('item'), t.Literal('method'), t.Literal('status'), t.Literal('created'),
      ])),
      order:    t.Optional(t.Union([t.Literal('asc'), t.Literal('desc')])),
    }),
    detail: { tags: ['rca'], summary: 'List RCA records' },
  })

  // ─── GET /rca/:id ─────────────────────────────────────────────────────────────
  .get('/:id', async ({ user, params, set }) => {
    const [row] = await db
      .select()
      .from(rca)
      .where(and(eq(rca.id, params.id), eq(rca.tenantId, user.tenantId)))
      .limit(1)

    if (!row) {
      set.status = 404
      return { success: false, error: { code: 'NOT_FOUND', message: 'RCA not found' } }
    }

    requireTenant(user, row.tenantId)

    // Fetch whys and fishbone contributors in parallel (active rows only)
    const [whys, contributors] = await Promise.all([
      db.select().from(rcaWhys)
        .where(and(eq(rcaWhys.rcaId, row.id), isNull(rcaWhys.archivedAt)))
        .orderBy(rcaWhys.step),
      db.select().from(rcaContributors)
        .where(and(eq(rcaContributors.rcaId, row.id), isNull(rcaContributors.archivedAt))),
    ])

    return { success: true, data: { ...row, whys, contributors } }
  }, {
    params: t.Object({ id: t.Numeric() }),
    detail: { tags: ['rca'], summary: 'Get RCA with 5-Whys and fishbone contributors' },
  })

  // ─── POST /rca ───────────────────────────────────────────────────────────────
  .post('/', async ({ user, body, set }) => {
    requireRole(user, ROLE.CONTRIBUTOR)

    if (!(await isActiveTenantMember(user.tenantId, body.assignedTo))) {
      set.status = 422
      return { success: false, error: { code: 'INVALID_ASSIGNEE', message: 'Assigned user is not an active member of this tenant' } }
    }

    if (!(await isTenantItem(user.tenantId, body.itemId))) {
      set.status = 422
      return { success: false, error: { code: 'INVALID_ITEM', message: 'Item not found in this tenant' } }
    }

    if (!(await isRcaMethodId(body.methodId, user.tenantId))) {
      set.status = 422
      return { success: false, error: { code: 'INVALID_METHOD', message: 'RCA method not available in this tenant' } }
    }

    // A new RCA always starts as a draft; review and approval follow the transitions.
    let statusId: number
    if (body.statusId === undefined) {
      const draftId = await statusIdForCode('draft', 'rca')
      if (draftId === null) {
        set.status = 422
        return { success: false, error: { code: 'INVALID_STATUS', message: 'RCA status "draft" is not configured' } }
      }
      statusId = draftId
    } else {
      const status = await statusForEntity(body.statusId, 'rca')
      if (!status) {
        set.status = 422
        return { success: false, error: { code: 'INVALID_STATUS', message: 'Invalid RCA status' } }
      }
      if (!RCA_INITIAL_STATUSES.includes(status.code)) {
        set.status = 422
        return {
          success: false,
          error: {
            code: 'INVALID_STATUS',
            message: `A new RCA must start as Draft, not '${status.code}'`,
            details: { allowed: [...RCA_INITIAL_STATUSES] },
          },
        }
      }
      statusId = status.id
    }

    const id = await withTransaction(async () => {
      const id = await insertAndGetId(rca, {
        tenantId:         user.tenantId,
        itemId:           body.itemId,
        name:             body.name,
        problemStatement: body.problemStatement,
        methodId:         body.methodId,
        statusId,
        assignedTo:       body.assignedTo,
        createdBy:        user.sub,
        notes:            body.notes,
      })

      await writeAudit({
        tenantId:   user.tenantId,
        entityType: ENTITY_TYPE.RCA,
        entityId:   id,
        action:     AUDIT_ACTION.INSERT,
        actorId:    user.sub,
      })
      return id
    })

    const [created] = await db.select().from(rca).where(eq(rca.id, id)).limit(1)
    set.status = 201
    return { success: true, data: created }
  }, {
    body: t.Object({
      itemId:           t.Number(),
      name:             t.String({ minLength: 3, maxLength: 160 }),
      problemStatement: t.String({ minLength: 10 }),
      methodId:         t.Number(),
      statusId:         t.Optional(t.Number()),
      assignedTo:       t.Number(),
      notes:            t.Optional(t.String()),
    }),
    detail: { tags: ['rca'], summary: 'Create a new RCA record (always starts as Draft; statusId defaults to Draft)' },
  })

  // ─── PATCH /rca/:id ──────────────────────────────────────────────────────────
  .patch('/:id', async ({ user, params, body, set }) => {
    requireRole(user, ROLE.CONTRIBUTOR)
    if (!hasUpdateFields(body)) return emptyUpdate(set)
    const expected = parseExpectedUpdatedAt(body.expectedUpdatedAt)
    if (!expected) return missingExpectedUpdatedAt(set)
    const [existing] = await db
      .select()
      .from(rca)
      .where(and(eq(rca.id, params.id), eq(rca.tenantId, user.tenantId)))
      .limit(1)

    if (!existing) {
      set.status = 404
      return { success: false, error: { code: 'NOT_FOUND', message: 'RCA not found' } }
    }

    if (existing.archivedAt) {
      set.status = 409
      return { success: false, error: { code: 'ARCHIVED', message: 'Cannot update an archived RCA' } }
    }

    requireTenant(user, existing.tenantId)

    if (body.assignedTo !== undefined && !(await isActiveTenantMember(user.tenantId, body.assignedTo))) {
      set.status = 422
      return { success: false, error: { code: 'INVALID_ASSIGNEE', message: 'Assigned user is not an active member of this tenant' } }
    }

    if (body.itemId !== undefined && !(await isTenantItem(user.tenantId, body.itemId))) {
      set.status = 422
      return { success: false, error: { code: 'INVALID_ITEM', message: 'Item not found in this tenant' } }
    }

    if (body.methodId !== undefined && !(await isRcaMethodId(body.methodId, user.tenantId))) {
      set.status = 422
      return { success: false, error: { code: 'INVALID_METHOD', message: 'RCA method not available in this tenant' } }
    }

    let statusChange: { from: string; to: string } | null = null
    if (body.statusId !== undefined && body.statusId !== existing.statusId) {
      const [toStatus, fromStatus] = [
        await statusForEntity(body.statusId, 'rca'),
        await statusForEntity(existing.statusId, 'rca'),
      ]
      if (!toStatus || !fromStatus) {
        set.status = 422
        return { success: false, error: { code: 'INVALID_STATUS', message: 'Invalid RCA status' } }
      }
      const blocked = transitionError(RCA_STATUS_TRANSITIONS, fromStatus.code, toStatus.code)
      if (blocked) {
        set.status = 422
        return blocked
      }
      // Only a manager can move an RCA into the approved or closed state.
      if (RCA_MANAGER_STATUSES.includes(toStatus.code)) requireRole(user, ROLE.MANAGER)
      statusChange = { from: fromStatus.code, to: toStatus.code }
    }

    const updates: Record<string, unknown> = { updatedBy: user.sub }
    if (body.name             !== undefined) updates.name             = body.name
    if (body.problemStatement !== undefined) updates.problemStatement = body.problemStatement
    if (body.notes            !== undefined) updates.notes            = body.notes
    if (body.itemId           !== undefined) updates.itemId           = body.itemId
    if (body.assignedTo       !== undefined) updates.assignedTo       = body.assignedTo
    if (body.methodId         !== undefined) updates.methodId         = body.methodId
    if (statusChange) {
      updates.statusId = body.statusId
      Object.assign(updates, rcaLifecycle(statusChange.to, user.sub))
    }

    try {
      const updated = await guardedUpdate<typeof rca.$inferSelect>({
        table:    rca,
        id:       params.id,
        tenantId: user.tenantId,
        expected,
        label:    'RCA',
        updates: (before) => {
          // The transition was checked against the status we read; refuse if it moved.
          if (statusChange && before.statusId !== existing.statusId) throw staleStatus()
          return updates
        },
        audit: (before, values) => ({
          tenantId:   user.tenantId,
          entityType: ENTITY_TYPE.RCA,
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
      name:             t.String({ minLength: 3, maxLength: 160 }),
      itemId:           t.Number(),
      problemStatement: t.String(),
      notes:            t.String(),
      assignedTo:       t.Number(),
      methodId:         t.Number(),
      statusId:         t.Number(),
      expectedUpdatedAt: t.String(),
    })),
    detail: { tags: ['rca'], summary: 'Update RCA fields (requires expectedUpdatedAt; statusId follows RCA transitions)' },
  })

  // ─── DELETE /rca/:id — soft archive ─────────────────────────────────────────
  .delete('/:id', async ({ user, params, set }) => {
    requireRole(user, ROLE.MANAGER)
    const [existing] = await db
      .select()
      .from(rca)
      .where(and(eq(rca.id, params.id), eq(rca.tenantId, user.tenantId)))
      .limit(1)

    if (!existing) {
      set.status = 404
      return { success: false, error: { code: 'NOT_FOUND', message: 'RCA not found' } }
    }

    requireTenant(user, existing.tenantId)

    if (existing.archivedAt) return { success: true, data: { message: 'Already archived' } }

    await withTransaction(async () => {
      await db.update(rca)
        .set({ archivedAt: new Date(), archivedBy: user.sub })
        .where(eq(rca.id, params.id))

      await writeAudit({
        tenantId:   user.tenantId,
        entityType: ENTITY_TYPE.RCA,
        entityId:   params.id,
        action:     AUDIT_ACTION.DELETE,
        actorId:    user.sub,
      })
    })

    return { success: true, data: { message: 'RCA archived' } }
  }, {
    params: t.Object({ id: t.Numeric() }),
    detail: { tags: ['rca'], summary: 'Archive RCA (soft delete)' },
  })

  // ─── 5-Whys: PUT /rca/:id/whys — replace entire chain ───────────────────────
  .put('/:id/whys', async ({ user, params, body, set }) => {
    requireRole(user, ROLE.CONTRIBUTOR)
    const expected = parseExpectedUpdatedAt(body.expectedUpdatedAt)
    if (!expected) return missingExpectedUpdatedAt(set)
    const byId = and(eq(rca.id, params.id), eq(rca.tenantId, user.tenantId))

    // Lock the RCA row, check archive state and version, then soft-archive the
    // existing chain and insert the new one (archive-only), all in one
    // transaction. The chain is part of the RCA's version: updatedAt is bumped.
    let rcaAfter: typeof rca.$inferSelect | undefined
    try {
      await withTransaction(async () => {
        const locked = await lockForWrite<typeof rca.$inferSelect>(rca, byId, expected, 'RCA')

        await db.update(rcaWhys)
          .set({ archivedAt: new Date(), archivedBy: user.sub })
          .where(and(eq(rcaWhys.rcaId, params.id), isNull(rcaWhys.archivedAt)))

        if (body.whys.length > 0) {
          await db.insert(rcaWhys).values(
            body.whys.map((w, i) => ({
              rcaId:   params.id,
              step:    i + 1,
              why:     w.why,
              because: w.because,
            }))
          )
        }

        await writeAudit({
          tenantId:   user.tenantId,
          entityType: ENTITY_TYPE.RCA,
          entityId:   params.id,
          action:     AUDIT_ACTION.UPDATE,
          actorId:    user.sub,
          diff:       { whys: body.whys },
        })

        await db.update(rca)
          .set({ updatedBy: user.sub, updatedAt: nextUpdatedAt(locked.updatedAt) })
          .where(byId)
        ;[rcaAfter] = await db.select().from(rca).where(byId).limit(1)
      })
    } catch (err) {
      return writeConflictResponse(err, set)
    }

    const whys = await db.select().from(rcaWhys)
      .where(and(eq(rcaWhys.rcaId, params.id), isNull(rcaWhys.archivedAt)))
      .orderBy(rcaWhys.step)
    return { success: true, data: { ...rcaAfter, whys } }
  }, {
    params: t.Object({ id: t.Numeric() }),
    body: t.Object({
      whys: t.Array(t.Object({
        why:     t.String({ minLength: 3 }),
        because: t.Optional(t.String()),
      }), { maxItems: 5 }),
      // Required: the handler answers 422 VALIDATION_ERROR when it is missing
      // or not ISO 8601, so the schema leaves it optional.
      expectedUpdatedAt: t.Optional(t.String()),
    }),
    detail: { tags: ['rca'], summary: 'Replace 5-Whys chain for an RCA (max 5 steps, requires expectedUpdatedAt)' },
  })

  // ─── Fishbone: PUT /rca/:id/contributors — replace all factors ───────────────
  .put('/:id/contributors', async ({ user, params, body, set }) => {
    requireRole(user, ROLE.CONTRIBUTOR)
    const expected = parseExpectedUpdatedAt(body.expectedUpdatedAt)
    if (!expected) return missingExpectedUpdatedAt(set)
    const byId = and(eq(rca.id, params.id), eq(rca.tenantId, user.tenantId))

    const [existing] = await db.select({ id: rca.id }).from(rca).where(byId).limit(1)
    if (!existing) {
      set.status = 404
      return { success: false, error: { code: 'NOT_FOUND', message: 'RCA not found' } }
    }

    for (const contributor of body.contributors) {
      if (!(await isRcaCategoryId(contributor.categoryId, user.tenantId))) {
        set.status = 422
        return { success: false, error: { code: 'INVALID_CATEGORY', message: 'RCA category not available in this tenant' } }
      }
    }

    // Lock, check archive state and version, soft-archive the previous set and
    // insert the new one in one transaction; bump the RCA's updatedAt.
    let rcaAfter: typeof rca.$inferSelect | undefined
    try {
      await withTransaction(async () => {
        const locked = await lockForWrite<typeof rca.$inferSelect>(rca, byId, expected, 'RCA')

        await db.update(rcaContributors)
          .set({ archivedAt: new Date(), archivedBy: user.sub })
          .where(and(eq(rcaContributors.rcaId, params.id), isNull(rcaContributors.archivedAt)))

        if (body.contributors.length > 0) {
          await db.insert(rcaContributors).values(
            body.contributors.map((c) => ({
              rcaId:       params.id,
              categoryId:  c.categoryId,
              factor:      c.factor,
              isRootCause: c.isRootCause ?? false,
            }))
          )
        }

        await writeAudit({
          tenantId:   user.tenantId,
          entityType: ENTITY_TYPE.RCA,
          entityId:   params.id,
          action:     AUDIT_ACTION.UPDATE,
          actorId:    user.sub,
          diff:       { contributors: body.contributors },
        })

        await db.update(rca)
          .set({ updatedBy: user.sub, updatedAt: nextUpdatedAt(locked.updatedAt) })
          .where(byId)
        ;[rcaAfter] = await db.select().from(rca).where(byId).limit(1)
      })
    } catch (err) {
      return writeConflictResponse(err, set)
    }

    const contributors = await db.select().from(rcaContributors)
      .where(and(eq(rcaContributors.rcaId, params.id), isNull(rcaContributors.archivedAt)))
    return { success: true, data: { ...rcaAfter, contributors } }
  }, {
    params: t.Object({ id: t.Numeric() }),
    body: t.Object({
      contributors: t.Array(t.Object({
        categoryId:  t.Number(),
        factor:      t.String({ minLength: 3 }),
        isRootCause: t.Optional(t.Boolean()),
      })),
      // Required; see PUT /rca/:id/whys.
      expectedUpdatedAt: t.Optional(t.String()),
    }),
    detail: { tags: ['rca'], summary: 'Replace fishbone contributing factors for an RCA (requires expectedUpdatedAt)' },
  })
