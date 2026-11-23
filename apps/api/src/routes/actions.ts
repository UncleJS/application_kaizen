import { Elysia, t } from 'elysia'
import { db, insertAndGetId, withTransaction } from '../lib/db'
import { writeAudit, buildDiff } from '../lib/audit'
import { authGuard, requireTenant, requireRole } from '../middleware/auth'
import { actions, lkpStatus, lkpPriority, users } from '@kaizen/db'
import { eq, and, desc, count, isNull, sql } from 'drizzle-orm'
import { likeContains } from '../lib/search'
import { AUDIT_ACTION, ENTITY_TYPE, ACTION_STATUS_TRANSITIONS, DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE, ROLE } from '@kaizen/shared'
import { isActiveTenantMember, isTenantItem, isTenantRca, isTenantTeam, statusForEntity, isPriorityId } from '../lib/tenant-validation'
import { invalidDate, readDateOnly } from '../lib/dates'

import {
  emptyUpdate,
  guardedUpdate,
  hasUpdateFields,
  missingExpectedUpdatedAt,
  optionalExpectedUpdatedAt,
  parseExpectedUpdatedAt,
  staleStatus,
  writeConflictResponse,
} from '../lib/concurrency'
import { actionLifecycle } from '../lib/status'

export const actionRoutes = new Elysia({ prefix: '/actions' })
  .use(authGuard)

  // ─── GET /actions ─────────────────────────────────────────────────────────────
  .get('/', async ({ user, query }) => {
    const page     = Math.max(1, query.page     ?? 1)
    const pageSize = Math.min(MAX_PAGE_SIZE, Math.max(1, query.pageSize ?? DEFAULT_PAGE_SIZE))
    const offset   = (page - 1) * pageSize

    const conditions = [
      eq(actions.tenantId, user.tenantId),
      isNull(actions.archivedAt),
    ]

    if (query.itemId)     conditions.push(eq(actions.itemId,    query.itemId))
    if (query.statusId)   conditions.push(eq(actions.statusId,  query.statusId))
    if (query.assignedTo) conditions.push(eq(actions.assignedTo,query.assignedTo))
    if (query.overdue) {
      conditions.push(sql`${actions.dueDate} < UTC_DATE()`)
      conditions.push(isNull(actions.completedAt))
    }
    if (query.search?.trim()) conditions.push(likeContains(actions.title, query.search.trim()))

    const where = and(...conditions)

    const [rows, [{ total }]] = await Promise.all([
      db
        .select({
          id:            actions.id,
          tenantId:      actions.tenantId,
          itemId:        actions.itemId,
          rcaId:         actions.rcaId,
          title:         actions.title,
          description:   actions.description,
          statusId:      actions.statusId,
          statusCode:    lkpStatus.code,
          priorityId:    actions.priorityId,
          priorityCode:  lkpPriority.code,
          assignedTo:    actions.assignedTo,
          assignedEmail: users.email,
          createdBy:     actions.createdBy,
          updatedBy:     actions.updatedBy,
          teamId:        actions.teamId,
          dueDate:       actions.dueDate,
          completedAt:   actions.completedAt,
          createdAt:     actions.createdAt,
          updatedAt:     actions.updatedAt,
          archivedAt:    actions.archivedAt,
        })
        .from(actions)
        .leftJoin(lkpStatus,   eq(actions.statusId,   lkpStatus.id))
        .leftJoin(lkpPriority, eq(actions.priorityId, lkpPriority.id))
        .leftJoin(users,       eq(actions.assignedTo,  users.id))
        .where(where)
        .orderBy(desc(actions.dueDate))
        .limit(pageSize)
        .offset(offset),
      db.select({ total: count() }).from(actions).where(where),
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
      itemId:     t.Optional(t.Numeric()),
      statusId:   t.Optional(t.Numeric()),
      assignedTo: t.Optional(t.Numeric()),
      overdue:    t.Optional(t.BooleanString()),
      search:     t.Optional(t.String()),
    }),
    detail: { tags: ['actions'], summary: 'List actions with pagination and filters' },
  })

  // ─── GET /actions/:id ────────────────────────────────────────────────────────
  .get('/:id', async ({ user, params, set }) => {
    const [row] = await db
      .select()
      .from(actions)
      .where(and(eq(actions.id, params.id), eq(actions.tenantId, user.tenantId)))
      .limit(1)

    if (!row) {
      set.status = 404
      return { success: false, error: { code: 'NOT_FOUND', message: 'Action not found' } }
    }

    requireTenant(user, row.tenantId)

    return { success: true, data: row }
  }, {
    params: t.Object({ id: t.Numeric() }),
    detail: { tags: ['actions'], summary: 'Get action by ID' },
  })

  // ─── POST /actions ───────────────────────────────────────────────────────────
  .post('/', async ({ user, body, set }) => {
    requireRole(user, ROLE.CONTRIBUTOR)

    if (!(await isActiveTenantMember(user.tenantId, body.assignedTo))) {
      set.status = 422
      return { success: false, error: { code: 'INVALID_ASSIGNEE', message: 'Assigned user is not an active member of this tenant' } }
    }

    if (body.teamId !== undefined && !(await isTenantTeam(user.tenantId, body.teamId))) {
      set.status = 422
      return { success: false, error: { code: 'INVALID_TEAM', message: 'Team not found in this tenant' } }
    }

    if (body.itemId !== undefined && !(await isTenantItem(user.tenantId, body.itemId))) {
      set.status = 422
      return { success: false, error: { code: 'INVALID_ITEM', message: 'Item not found in this tenant' } }
    }

    if (body.rcaId !== undefined && !(await isTenantRca(user.tenantId, body.rcaId))) {
      set.status = 422
      return { success: false, error: { code: 'INVALID_RCA', message: 'RCA not found in this tenant' } }
    }

    const actionStatus = await statusForEntity(body.statusId, 'action')
    if (!actionStatus) {
      set.status = 422
      return { success: false, error: { code: 'INVALID_STATUS', message: 'Invalid action status' } }
    }

    if (body.priorityId !== undefined && !(await isPriorityId(body.priorityId))) {
      set.status = 422
      return { success: false, error: { code: 'INVALID_PRIORITY', message: 'Invalid priority' } }
    }

    let dueDate: Date | undefined
    if (body.dueDate) {
      const parsed = readDateOnly(body.dueDate)
      if (parsed === false) {
        set.status = 422
        return invalidDate('dueDate')
      }
      dueDate = parsed ?? undefined
    }

    const id = await withTransaction(async () => {
      const id = await insertAndGetId(actions, {
        tenantId:    user.tenantId,
        itemId:      body.itemId,
        rcaId:       body.rcaId,
        title:       body.title,
        description: body.description,
        statusId:    actionStatus.id,
        completedAt: actionStatus.code === 'complete' ? new Date() : undefined,
        priorityId:  body.priorityId,
        assignedTo:  body.assignedTo,
        createdBy:   user.sub,
        teamId:      body.teamId,
        dueDate,
      })

      await writeAudit({
        tenantId:   user.tenantId,
        entityType: ENTITY_TYPE.ACTION,
        entityId:   id,
        action:     AUDIT_ACTION.INSERT,
        actorId:    user.sub,
      })
      return id
    })

    const [created] = await db.select().from(actions).where(eq(actions.id, id)).limit(1)
    set.status = 201
    return { success: true, data: created }
  }, {
    body: t.Object({
      itemId:      t.Number(),
      title:       t.String({ minLength: 3 }),
      statusId:    t.Number(),
      assignedTo:  t.Number(),
      rcaId:       t.Optional(t.Number()),
      description: t.Optional(t.String()),
      priorityId:  t.Optional(t.Number()),
      teamId:      t.Optional(t.Number()),
      dueDate:     t.Optional(t.String()),
    }),
    detail: { tags: ['actions'], summary: 'Create action linked to an item' },
  })

  // ─── PATCH /actions/:id ──────────────────────────────────────────────────────
  .patch('/:id', async ({ user, params, body, set }) => {
    requireRole(user, ROLE.CONTRIBUTOR)
    if (!hasUpdateFields(body)) return emptyUpdate(set)
    const expected = parseExpectedUpdatedAt(body.expectedUpdatedAt)
    if (!expected) return missingExpectedUpdatedAt(set)
    const [existing] = await db
      .select()
      .from(actions)
      .where(and(eq(actions.id, params.id), eq(actions.tenantId, user.tenantId)))
      .limit(1)

    if (!existing) {
      set.status = 404
      return { success: false, error: { code: 'NOT_FOUND', message: 'Action not found' } }
    }

    if (existing.archivedAt) {
      set.status = 409
      return { success: false, error: { code: 'ARCHIVED', message: 'Cannot update an archived action' } }
    }

    requireTenant(user, existing.tenantId)

    if (body.assignedTo !== undefined && !(await isActiveTenantMember(user.tenantId, body.assignedTo))) {
      set.status = 422
      return { success: false, error: { code: 'INVALID_ASSIGNEE', message: 'Assigned user is not an active member of this tenant' } }
    }

    if (body.teamId !== undefined && !(await isTenantTeam(user.tenantId, body.teamId))) {
      set.status = 422
      return { success: false, error: { code: 'INVALID_TEAM', message: 'Team not found in this tenant' } }
    }

    if (body.priorityId !== undefined && !(await isPriorityId(body.priorityId))) {
      set.status = 422
      return { success: false, error: { code: 'INVALID_PRIORITY', message: 'Invalid priority' } }
    }

    const updates: Record<string, unknown> = { updatedBy: user.sub }
    if (body.title       !== undefined) updates.title       = body.title
    if (body.description !== undefined) updates.description = body.description
    if (body.priorityId  !== undefined) updates.priorityId  = body.priorityId
    if (body.assignedTo  !== undefined) updates.assignedTo  = body.assignedTo
    if (body.teamId      !== undefined) updates.teamId      = body.teamId
    if (body.dueDate !== undefined) {
      const parsed = readDateOnly(body.dueDate)
      if (parsed === false) {
        set.status = 422
        return invalidDate('dueDate')
      }
      updates.dueDate = parsed
    }

    try {
      const updated = await guardedUpdate<typeof actions.$inferSelect>({
        table:    actions,
        id:       params.id,
        tenantId: user.tenantId,
        expected,
        label:    'Action',
        updates,
        audit: (before, values) => ({
          tenantId:   user.tenantId,
          entityType: ENTITY_TYPE.ACTION,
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
      priorityId:  t.Number(),
      assignedTo:  t.Number(),
      teamId:      t.Number(),
      dueDate:     t.Union([t.String(), t.Null()]),
      expectedUpdatedAt: t.String(),
    })),
    detail: { tags: ['actions'], summary: 'Update action fields (requires expectedUpdatedAt)' },
  })

  // ─── PATCH /actions/:id/status ───────────────────────────────────────────────
  .patch('/:id/status', async ({ user, params, body, set }) => {
    requireRole(user, ROLE.CONTRIBUTOR)
    const expected = optionalExpectedUpdatedAt(body.expectedUpdatedAt)
    if (expected === null) return missingExpectedUpdatedAt(set)
    const [existing] = await db
      .select()
      .from(actions)
      .where(and(eq(actions.id, params.id), eq(actions.tenantId, user.tenantId)))
      .limit(1)

    if (!existing) {
      set.status = 404
      return { success: false, error: { code: 'NOT_FOUND', message: 'Action not found' } }
    }

    if (existing.archivedAt) {
      set.status = 409
      return { success: false, error: { code: 'ARCHIVED', message: 'Cannot change the status of an archived action' } }
    }

    requireTenant(user, existing.tenantId)

    const [fromStatus, toStatus] = await Promise.all([
      db
        .select({ id: lkpStatus.id, code: lkpStatus.code })
        .from(lkpStatus)
        .where(and(eq(lkpStatus.id, existing.statusId), eq(lkpStatus.entityType, 'action')))
        .limit(1),
      db
        .select({ id: lkpStatus.id, code: lkpStatus.code })
        .from(lkpStatus)
        .where(and(eq(lkpStatus.id, body.toStatusId), eq(lkpStatus.entityType, 'action')))
        .limit(1),
    ])

    const currentStatus = fromStatus[0]
    const targetStatus = toStatus[0]

    if (!currentStatus || !targetStatus) {
      set.status = 422
      return { success: false, error: { code: 'INVALID_STATUS', message: 'Invalid action status transition payload' } }
    }

    if (currentStatus.code !== body.fromStatusCode || targetStatus.code !== body.toStatusCode) {
      set.status = 422
      return {
        success: false,
        error: {
          code: 'STATUS_MISMATCH',
          message: 'Status transition payload does not match stored status values',
        },
      }
    }

    const allowedNext = ACTION_STATUS_TRANSITIONS[currentStatus.code ?? ''] ?? []
    if (!allowedNext.includes(targetStatus.code)) {
      set.status = 422
      return {
        success: false,
        error: {
          code:    'INVALID_TRANSITION',
          message: `Transition from '${currentStatus.code}' to '${targetStatus.code}' is not allowed`,
          details: { allowed: allowedNext },
        },
      }
    }

    try {
      const updated = await guardedUpdate<typeof actions.$inferSelect>({
        table:    actions,
        id:       params.id,
        tenantId: user.tenantId,
        expected: expected ?? null,
        label:    'Action',
        updates: (before) => {
          if (before.statusId !== existing.statusId) throw staleStatus()
          return { statusId: targetStatus.id, updatedBy: user.sub, ...actionLifecycle(targetStatus.code) }
        },
        audit: () => ({
          tenantId:   user.tenantId,
          entityType: ENTITY_TYPE.ACTION,
          entityId:   params.id,
          action:     AUDIT_ACTION.STATUS_CHANGE,
          actorId:    user.sub,
          diff:       { status: [currentStatus.code, targetStatus.code] },
        }),
      })
      return { success: true, data: updated }
    } catch (err) {
      return writeConflictResponse(err, set)
    }
  }, {
    params: t.Object({ id: t.Numeric() }),
    body: t.Object({
      toStatusId:     t.Number(),
      toStatusCode:   t.String(),
      fromStatusCode: t.String(),
      expectedUpdatedAt: t.Optional(t.String()),
    }),
    detail: { tags: ['actions'], summary: 'Transition action status' },
  })

  // ─── DELETE /actions/:id — soft archive ──────────────────────────────────────
  .delete('/:id', async ({ user, params, set }) => {
    requireRole(user, ROLE.MANAGER)
    const [existing] = await db
      .select()
      .from(actions)
      .where(and(eq(actions.id, params.id), eq(actions.tenantId, user.tenantId)))
      .limit(1)

    if (!existing) {
      set.status = 404
      return { success: false, error: { code: 'NOT_FOUND', message: 'Action not found' } }
    }

    requireTenant(user, existing.tenantId)

    if (existing.archivedAt) return { success: true, data: { message: 'Already archived' } }

    await withTransaction(async () => {
      await db.update(actions)
        .set({ archivedAt: new Date(), archivedBy: user.sub })
        .where(eq(actions.id, params.id))

      await writeAudit({
        tenantId:   user.tenantId,
        entityType: ENTITY_TYPE.ACTION,
        entityId:   params.id,
        action:     AUDIT_ACTION.DELETE,
        actorId:    user.sub,
      })
    })

    return { success: true, data: { message: 'Action archived' } }
  }, {
    params: t.Object({ id: t.Numeric() }),
    detail: { tags: ['actions'], summary: 'Archive action (soft delete)' },
  })
