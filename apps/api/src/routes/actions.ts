import { Elysia, t } from 'elysia'
import { db, insertAndGetId, withTransaction } from '../lib/db'
import { writeAudit, buildDiff } from '../lib/audit'
import { authGuard, requireTenant, requireRole } from '../middleware/auth'
import { actions, lkpStatus, lkpPriority, users } from '@kaizen/db'
import { eq, and, asc, desc, count, isNull, sql, type AnyColumn, type SQL } from 'drizzle-orm'
import { likeContains } from '../lib/search'
import { AUDIT_ACTION, ENTITY_TYPE, ACTION_STATUS_TRANSITIONS, ACTION_INITIAL_STATUS, DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE, ROLE } from '@kaizen/shared'
import { isActiveTenantMember, isTenantItem, isTenantRca, isTenantTeam, isPriorityId } from '../lib/tenant-validation'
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
import { actionIsOverdue } from '../lib/overdue'
import { initialStatus, updateAuditAction } from '../lib/create-status'

// Sortable columns for GET /actions (?sort=…&order=asc|desc). Lookup columns
// sort by the lookup's sort order, the assignee by name.
const ACTION_SORT_COLUMNS = {
  title:    () => [actions.title],
  status:   () => [lkpStatus.sortOrder],
  priority: () => [lkpPriority.sortOrder],
  dueDate:  () => [actions.dueDate],
  assigned: () => [users.firstName, users.lastName],
  created:  () => [actions.createdAt],
} as const

type ActionSortKey = keyof typeof ACTION_SORT_COLUMNS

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
    // Overdue = past due and still open (not complete, not cancelled).
    if (query.overdue) conditions.push(actionIsOverdue())
    if (query.search?.trim()) conditions.push(likeContains(actions.title, query.search.trim()))

    const where = and(...conditions)

    // Server-side sort over the whole result set; id keeps paging stable.
    const sortKey: ActionSortKey | undefined = query.sort
    const dir = query.order === 'desc' ? desc : asc
    const orderBy: SQL[] = sortKey
      ? [...(ACTION_SORT_COLUMNS[sortKey]() as AnyColumn[]).map((col) => dir(col)), dir(actions.id)]
      : [desc(actions.dueDate), desc(actions.id)]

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
          statusLabel:   lkpStatus.label,
          priorityId:    actions.priorityId,
          priorityCode:  lkpPriority.code,
          priorityLabel: lkpPriority.label,
          assignedTo:    actions.assignedTo,
          assignedEmail: users.email,
          assignedName:  sql<string | null>`TRIM(CONCAT(COALESCE(${users.firstName}, ''), ' ', COALESCE(${users.lastName}, '')))`,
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
        .orderBy(...orderBy)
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
      sort:       t.Optional(t.Union([
        t.Literal('title'), t.Literal('status'), t.Literal('priority'),
        t.Literal('dueDate'), t.Literal('assigned'), t.Literal('created'),
      ])),
      order:      t.Optional(t.Union([t.Literal('asc'), t.Literal('desc')])),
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

    // A new action always starts as Not Started; later statuses go through
    // PATCH /actions/:id/status so the transition rules apply.
    const initial = await initialStatus('action', ACTION_INITIAL_STATUS, body.statusId)
    if (!initial.ok) {
      set.status = 422
      return initial.error
    }
    const actionStatus = initial.status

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
      // Optional: defaults to Not Started, the only status allowed on create.
      statusId:    t.Optional(t.Number()),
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
          ...updateAuditAction(buildDiff(before as any, values)),
          actorId:    user.sub,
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
          meta:       body.note?.trim() ? { note: body.note.trim() } : undefined,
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
      note:           t.Optional(t.String({ maxLength: 1000 })),
      expectedUpdatedAt: t.Optional(t.String()),
    }),
    detail: { tags: ['actions'], summary: 'Transition action status (optional note is stored on the audit row)' },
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
