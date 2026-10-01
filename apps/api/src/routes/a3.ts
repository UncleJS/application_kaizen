import { Elysia, t } from 'elysia'
import { db, insertAndGetId, withTransaction } from '../lib/db'
import { writeAudit, buildDiff } from '../lib/audit'
import { authGuard, requireTenant, requireRole } from '../middleware/auth'
import { a3Reports } from '@kaizen/db'
import { eq, and, desc, count, isNull } from 'drizzle-orm'
import { likeContains } from '../lib/search'
import { AUDIT_ACTION, ENTITY_TYPE, DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE, ROLE } from '@kaizen/shared'
import { isActiveTenantMember, isTenantEvent, isTenantItem, statusForEntity } from '../lib/tenant-validation'

export const a3Routes = new Elysia({ prefix: '/a3' })
  .use(authGuard)

  // ─── GET /a3 ──────────────────────────────────────────────────────────────────
  .get('/', async ({ user, query }) => {
    const page     = Math.max(1, query.page     ?? 1)
    const pageSize = Math.min(MAX_PAGE_SIZE, Math.max(1, query.pageSize ?? DEFAULT_PAGE_SIZE))
    const offset   = (page - 1) * pageSize

    const conditions = [
      eq(a3Reports.tenantId, user.tenantId),
      isNull(a3Reports.archivedAt),
    ]
    if (query.statusId)   conditions.push(eq(a3Reports.statusId,   query.statusId))
    if (query.assignedTo) conditions.push(eq(a3Reports.assignedTo, query.assignedTo))
    if (query.itemId)     conditions.push(eq(a3Reports.itemId,     query.itemId))
    if (query.eventId)    conditions.push(eq(a3Reports.eventId,    query.eventId))
    if (query.search?.trim()) conditions.push(likeContains(a3Reports.title, query.search.trim()))

    const where = and(...conditions)

    const [rows, [{ total }]] = await Promise.all([
      db.select().from(a3Reports).where(where).orderBy(desc(a3Reports.createdAt)).limit(pageSize).offset(offset),
      db.select({ total: count() }).from(a3Reports).where(where),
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
      itemId:     t.Optional(t.Numeric()),
      eventId:    t.Optional(t.Numeric()),
      search:     t.Optional(t.String()),
    }),
    detail: { tags: ['a3'], summary: 'List A3 reports' },
  })

  // ─── GET /a3/:id ──────────────────────────────────────────────────────────────
  .get('/:id', async ({ user, params, set }) => {
    const [row] = await db
      .select()
      .from(a3Reports)
      .where(and(eq(a3Reports.id, params.id), eq(a3Reports.tenantId, user.tenantId)))
      .limit(1)

    if (!row) {
      set.status = 404
      return { success: false, error: { code: 'NOT_FOUND', message: 'A3 report not found' } }
    }

    requireTenant(user, row.tenantId)

    return { success: true, data: row }
  }, {
    params: t.Object({ id: t.Numeric() }),
    detail: { tags: ['a3'], summary: 'Get A3 report by ID' },
  })

  // ─── POST /a3 ─────────────────────────────────────────────────────────────────
  .post('/', async ({ user, body, set }) => {
    requireRole(user, ROLE.CONTRIBUTOR)

    if (!(await isActiveTenantMember(user.tenantId, body.assignedTo))) {
      set.status = 422
      return { success: false, error: { code: 'INVALID_ASSIGNEE', message: 'Assigned user is not an active member of this tenant' } }
    }

    if (body.itemId !== undefined && !(await isTenantItem(user.tenantId, body.itemId))) {
      set.status = 422
      return { success: false, error: { code: 'INVALID_ITEM', message: 'Item not found in this tenant' } }
    }

    if (body.eventId !== undefined && !(await isTenantEvent(user.tenantId, body.eventId))) {
      set.status = 422
      return { success: false, error: { code: 'INVALID_EVENT', message: 'Kaizen event not found in this tenant' } }
    }

    if (!(await statusForEntity(body.statusId, 'a3'))) {
      set.status = 422
      return { success: false, error: { code: 'INVALID_STATUS', message: 'Invalid A3 status' } }
    }

    const id = await withTransaction(async () => {
      const id = await insertAndGetId(a3Reports, {
        tenantId:           user.tenantId,
        itemId:             body.itemId,
        eventId:            body.eventId,
        title:              body.title,
        statusId:           body.statusId,
        assignedTo:         body.assignedTo,
        createdBy:          user.sub,
        background:         body.background,
        currentState:       body.currentState,
        goal:               body.goal,
        rootCauseSummary:   body.rootCauseSummary,
        countermeasures:    body.countermeasures,
        implementationPlan: body.implementationPlan,
        results:            body.results,
        followUp:           body.followUp,
      })

      await writeAudit({
        tenantId:   user.tenantId,
        entityType: ENTITY_TYPE.A3_REPORT,
        entityId:   id,
        action:     AUDIT_ACTION.INSERT,
        actorId:    user.sub,
      })
      return id
    })

    const [created] = await db.select().from(a3Reports).where(eq(a3Reports.id, id)).limit(1)
    set.status = 201
    return { success: true, data: created }
  }, {
    body: t.Object({
      title:              t.String({ minLength: 3 }),
      statusId:           t.Number(),
      assignedTo:         t.Number(),
      itemId:             t.Optional(t.Number()),
      eventId:            t.Optional(t.Number()),
      background:         t.Optional(t.String()),
      currentState:       t.Optional(t.String()),
      goal:               t.Optional(t.String()),
      rootCauseSummary:   t.Optional(t.String()),
      countermeasures:    t.Optional(t.String()),
      implementationPlan: t.Optional(t.String()),
      results:            t.Optional(t.String()),
      followUp:           t.Optional(t.String()),
    }),
    detail: { tags: ['a3'], summary: 'Create A3 report' },
  })

  // ─── PATCH /a3/:id ────────────────────────────────────────────────────────────
  .patch('/:id', async ({ user, params, body, set }) => {
    requireRole(user, ROLE.CONTRIBUTOR)
    const [existing] = await db
      .select()
      .from(a3Reports)
      .where(and(eq(a3Reports.id, params.id), eq(a3Reports.tenantId, user.tenantId)))
      .limit(1)

    if (!existing) {
      set.status = 404
      return { success: false, error: { code: 'NOT_FOUND', message: 'A3 report not found' } }
    }

    if (existing.archivedAt) {
      set.status = 409
      return { success: false, error: { code: 'ARCHIVED', message: 'Cannot update an archived A3 report' } }
    }

    requireTenant(user, existing.tenantId)

    if (body.assignedTo !== undefined && !(await isActiveTenantMember(user.tenantId, body.assignedTo))) {
      set.status = 422
      return { success: false, error: { code: 'INVALID_ASSIGNEE', message: 'Assigned user is not an active member of this tenant' } }
    }

    if (body.approvedBy !== undefined && !(await isActiveTenantMember(user.tenantId, body.approvedBy))) {
      set.status = 422
      return { success: false, error: { code: 'INVALID_APPROVER', message: 'Approver is not an active member of this tenant' } }
    }

    if (body.itemId !== undefined && !(await isTenantItem(user.tenantId, body.itemId))) {
      set.status = 422
      return { success: false, error: { code: 'INVALID_ITEM', message: 'Item not found in this tenant' } }
    }

    if (body.statusId !== undefined && !(await statusForEntity(body.statusId, 'a3'))) {
      set.status = 422
      return { success: false, error: { code: 'INVALID_STATUS', message: 'Invalid A3 status' } }
    }

    const updates: Record<string, unknown> = { updatedBy: user.sub }
    const textFields = [
      'title', 'background', 'currentState', 'goal', 'rootCauseSummary',
      'countermeasures', 'implementationPlan', 'results', 'followUp',
    ] as const
    for (const f of textFields) {
      if (body[f] !== undefined) updates[f] = body[f]
    }
    if (body.statusId    !== undefined) updates.statusId    = body.statusId
    if (body.itemId      !== undefined) updates.itemId      = body.itemId
    if (body.assignedTo  !== undefined) updates.assignedTo  = body.assignedTo
    if (body.approvedBy  !== undefined) {
      updates.approvedBy = body.approvedBy
      updates.approvedAt = new Date()
    }

    await withTransaction(async () => {
      await db.update(a3Reports).set(updates as any).where(eq(a3Reports.id, params.id))

      const diff = buildDiff(existing as any, updates)
      await writeAudit({
        tenantId:   user.tenantId,
        entityType: ENTITY_TYPE.A3_REPORT,
        entityId:   params.id,
        action:     AUDIT_ACTION.UPDATE,
        actorId:    user.sub,
        diff,
      })
    })

    const [updated] = await db.select().from(a3Reports).where(eq(a3Reports.id, params.id)).limit(1)
    return { success: true, data: updated }
  }, {
    params: t.Object({ id: t.Numeric() }),
    body: t.Partial(t.Object({
      title:              t.String(),
      statusId:           t.Number(),
      itemId:             t.Number(),
      assignedTo:         t.Number(),
      approvedBy:         t.Number(),
      background:         t.String(),
      currentState:       t.String(),
      goal:               t.String(),
      rootCauseSummary:   t.String(),
      countermeasures:    t.String(),
      implementationPlan: t.String(),
      results:            t.String(),
      followUp:           t.String(),
    })),
    detail: { tags: ['a3'], summary: 'Update A3 report sections; pass approvedBy to approve' },
  })

  // ─── DELETE /a3/:id — soft archive ───────────────────────────────────────────
  .delete('/:id', async ({ user, params, set }) => {
    requireRole(user, ROLE.MANAGER)
    const [existing] = await db
      .select()
      .from(a3Reports)
      .where(and(eq(a3Reports.id, params.id), eq(a3Reports.tenantId, user.tenantId)))
      .limit(1)

    if (!existing) {
      set.status = 404
      return { success: false, error: { code: 'NOT_FOUND', message: 'A3 report not found' } }
    }

    requireTenant(user, existing.tenantId)

    if (existing.archivedAt) return { success: true, data: { message: 'Already archived' } }

    await withTransaction(async () => {
      await db.update(a3Reports)
        .set({ archivedAt: new Date(), archivedBy: user.sub })
        .where(eq(a3Reports.id, params.id))

      await writeAudit({
        tenantId:   user.tenantId,
        entityType: ENTITY_TYPE.A3_REPORT,
        entityId:   params.id,
        action:     AUDIT_ACTION.DELETE,
        actorId:    user.sub,
      })
    })

    return { success: true, data: { message: 'A3 report archived' } }
  }, {
    params: t.Object({ id: t.Numeric() }),
    detail: { tags: ['a3'], summary: 'Archive A3 report (soft delete)' },
  })
