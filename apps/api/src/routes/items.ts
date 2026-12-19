import { Elysia, t } from 'elysia'
import { db, insertAndGetId, withTransaction } from '../lib/db'
import { writeAudit, buildDiff } from '../lib/audit'
import { authGuard, requireTenant, requireRole, roleRank } from '../middleware/auth'
import {
  items,
  tenants,
  auditLog,
  lkpStatus,
  lkpImpact,
  lkpLikelihood,
  lkpItemType,
  lkpPriority,
  users,
} from '@kaizen/db'
import { eq, and, asc, desc, count, like, sql, isNull, type AnyColumn, type SQL } from 'drizzle-orm'
import { AUDIT_ACTION, ENTITY_TYPE, ITEM_STATUS_TRANSITIONS, ITEM_INITIAL_STATUS, DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE, ROLE } from '@kaizen/shared'
import {
  isActiveTenantMember,
  isTenantArea,
  isTenantTeam,
  isItemTypeId,
  isCategoryIdForTenant,
  isPriorityId,
  isImpactId,
  isLikelihoodId,
} from '../lib/tenant-validation'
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
import { itemLifecycle } from '../lib/status'
import { initialStatus, updateAuditAction } from '../lib/create-status'

// Sortable columns for GET /items (?sort=…&order=asc|desc). Lookup columns
// sort by the lookup's label or sort order, the assignee by name.
const ITEM_SORT_COLUMNS = {
  ref:      () => [items.refNumber],
  title:    () => [items.title],
  itemType: () => [lkpItemType.label],
  status:   () => [lkpStatus.sortOrder],
  priority: () => [lkpPriority.sortOrder],
  dueDate:  () => [items.dueDate],
  assigned: () => [users.firstName, users.lastName],
  created:  () => [items.createdAt],
} as const

type ItemSortKey = keyof typeof ITEM_SORT_COLUMNS

async function scoreRisk(impactId?: number | null, likelihoodId?: number | null): Promise<number | null> {
  if (!impactId || !likelihoodId) return null
  const [impact] = await db.select({ sortOrder: lkpImpact.sortOrder }).from(lkpImpact).where(eq(lkpImpact.id, impactId)).limit(1)
  const [likelihood] = await db.select({ sortOrder: lkpLikelihood.sortOrder }).from(lkpLikelihood).where(eq(lkpLikelihood.id, likelihoodId)).limit(1)
  if (!impact || !likelihood) return null
  return impact.sortOrder * likelihood.sortOrder
}

export const itemRoutes = new Elysia({ prefix: '/items' })
  .use(authGuard)

  // ─── GET /items ─────────────────────────────────────────────────────────────
  .get('/', async ({ user, query }) => {
    const page     = Math.max(1, query.page     ?? 1)
    const pageSize = Math.min(MAX_PAGE_SIZE, Math.max(1, query.pageSize ?? DEFAULT_PAGE_SIZE))
    const offset   = (page - 1) * pageSize

    const conditions = [eq(items.tenantId, user.tenantId), isNull(items.archivedAt)]

    if (query.statusId)   conditions.push(eq(items.statusId,   query.statusId))
    if (query.itemTypeId) conditions.push(eq(items.itemTypeId, query.itemTypeId))
    if (query.assignedTo) conditions.push(eq(items.assignedTo, query.assignedTo))
    if (query.teamId)     conditions.push(eq(items.teamId,     query.teamId))
    if (query.areaId)     conditions.push(eq(items.areaId,     query.areaId))
    if (query.priorityId) conditions.push(eq(items.priorityId, query.priorityId))
    if (query.search) {
      // Drizzle's like() parameterises the value safely. Escape LIKE meta
      // characters so a literal '%' or '_' in the user's search doesn't
      // become a wildcard, and cap length at 50 to bound query cost.
      const safe = query.search.slice(0, 50).replace(/[\\%_]/g, '\\$&')
      conditions.push(like(items.title, `%${safe}%`))
    }

    const where = and(...conditions)

    // Server-side sort over the whole result set; id keeps paging stable.
    const sortKey: ItemSortKey | undefined = query.sort
    const dir = query.order === 'desc' ? desc : asc
    const orderBy: SQL[] = sortKey
      ? [...(ITEM_SORT_COLUMNS[sortKey]() as AnyColumn[]).map((col) => dir(col)), dir(items.id)]
      : [desc(items.createdAt), desc(items.id)]

    const [rows, [{ total }]] = await Promise.all([
      db
        .select({ item: items })
        .from(items)
        .leftJoin(lkpItemType, eq(items.itemTypeId, lkpItemType.id))
        .leftJoin(lkpStatus,   eq(items.statusId,   lkpStatus.id))
        .leftJoin(lkpPriority, eq(items.priorityId, lkpPriority.id))
        .leftJoin(users,       eq(items.assignedTo, users.id))
        .where(where)
        .orderBy(...orderBy)
        .limit(pageSize)
        .offset(offset)
        .then((joined) => joined.map((row) => row.item)),
      db.select({ total: count() }).from(items).where(where),
    ])

    return {
      success: true,
      data:    rows,
      pagination: {
        page,
        pageSize,
        total,
        totalPages: Math.ceil(total / pageSize),
      },
    }
  }, {
    query: t.Object({
      page:       t.Optional(t.Numeric()),
      pageSize:   t.Optional(t.Numeric()),
      statusId:   t.Optional(t.Numeric()),
      itemTypeId: t.Optional(t.Numeric()),
      assignedTo: t.Optional(t.Numeric()),
      teamId:     t.Optional(t.Numeric()),
      areaId:     t.Optional(t.Numeric()),
      priorityId: t.Optional(t.Numeric()),
      search:     t.Optional(t.String()),
      sort:       t.Optional(t.Union([
        t.Literal('ref'), t.Literal('title'), t.Literal('itemType'), t.Literal('status'),
        t.Literal('priority'), t.Literal('dueDate'), t.Literal('assigned'), t.Literal('created'),
      ])),
      order:      t.Optional(t.Union([t.Literal('asc'), t.Literal('desc')])),
    }),
    detail: { tags: ['items'], summary: 'List items with pagination, filters and sorting' },
  })

  // ─── GET /items/:id ─────────────────────────────────────────────────────────
  .get('/:id', async ({ user, params, set }) => {
    const [item] = await db
      .select()
      .from(items)
      .where(and(eq(items.id, params.id), eq(items.tenantId, user.tenantId)))
      .limit(1)

    if (!item) {
      set.status = 404
      return { success: false, error: { code: 'NOT_FOUND', message: 'Item not found' } }
    }

    requireTenant(user, item.tenantId)
    return { success: true, data: item }
  }, {
    params: t.Object({ id: t.Numeric() }),
    detail: { tags: ['items'], summary: 'Get item by ID' },
  })

  // ─── POST /items ─────────────────────────────────────────────────────────────
  .post('/', async ({ user, body, set }) => {
    requireRole(user, ROLE.CONTRIBUTOR)

    if (!(await isActiveTenantMember(user.tenantId, body.assignedTo))) {
      set.status = 422
      return { success: false, error: { code: 'INVALID_ASSIGNEE', message: 'Assigned user is not an active member of this tenant' } }
    }

    if (!(await isItemTypeId(body.itemTypeId, user.tenantId))) {
      set.status = 422
      return { success: false, error: { code: 'INVALID_ITEM_TYPE', message: 'Item type not available in this tenant' } }
    }

    // A new item always starts as Draft; later statuses go through
    // PATCH /items/:id/status so the transition rules and dates apply.
    const initial = await initialStatus('item', ITEM_INITIAL_STATUS, body.statusId)
    if (!initial.ok) {
      set.status = 422
      return initial.error
    }
    const itemStatus = initial.status

    if (body.categoryId !== undefined && !(await isCategoryIdForTenant(body.categoryId, user.tenantId))) {
      set.status = 422
      return { success: false, error: { code: 'INVALID_CATEGORY', message: 'Category not available in this tenant' } }
    }

    if (body.priorityId !== undefined && !(await isPriorityId(body.priorityId))) {
      set.status = 422
      return { success: false, error: { code: 'INVALID_PRIORITY', message: 'Invalid priority' } }
    }

    if (body.impactId !== undefined && !(await isImpactId(body.impactId))) {
      set.status = 422
      return { success: false, error: { code: 'INVALID_IMPACT', message: 'Invalid impact' } }
    }

    if (body.likelihoodId !== undefined && !(await isLikelihoodId(body.likelihoodId))) {
      set.status = 422
      return { success: false, error: { code: 'INVALID_LIKELIHOOD', message: 'Invalid likelihood' } }
    }

    if (body.teamId !== undefined && !(await isTenantTeam(user.tenantId, body.teamId))) {
      set.status = 422
      return { success: false, error: { code: 'INVALID_TEAM', message: 'Team not found in this tenant' } }
    }

    if (body.areaId !== undefined && !(await isTenantArea(user.tenantId, body.areaId))) {
      set.status = 422
      return { success: false, error: { code: 'INVALID_AREA', message: 'Area not found in this tenant' } }
    }

    // Resolve initial status timestamps from the stored status code.
    const opened = itemLifecycle(null, itemStatus.code)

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
      await db.select({ id: tenants.id }).from(tenants).where(eq(tenants.id, user.tenantId)).limit(1).for('update')

      const year = new Date().getUTCFullYear()
      const [{ cnt }] = await db
        .select({ cnt: count() })
        .from(items)
        .where(and(
          eq(items.tenantId, user.tenantId),
          sql`YEAR(created_at_UTC) = ${year}`,
        ))
      const refNumber = `KZ-${year}-${String(Number(cnt) + 1).padStart(4, '0')}`

      const id = await insertAndGetId(items, {
        tenantId:    user.tenantId,
        refNumber,
        title:       body.title,
        description: body.description,
        itemTypeId:  body.itemTypeId,
        categoryId:  body.categoryId,
        statusId:    itemStatus.id,
        ...opened,
        priorityId:  body.priorityId,
        impactId:    body.impactId,
        likelihoodId:body.likelihoodId,
        assignedTo:  body.assignedTo,
        createdBy:   user.sub,
        teamId:      body.teamId,
        areaId:      body.areaId,
        dueDate,
        riskScore:   await scoreRisk(body.impactId, body.likelihoodId),
      })

      await writeAudit({
        tenantId:   user.tenantId,
        entityType: ENTITY_TYPE.ITEM,
        entityId:   id,
        action:     AUDIT_ACTION.INSERT,
        actorId:    user.sub,
      })
      return id
    })

    // Return the created item
    const [created] = await db.select().from(items).where(eq(items.id, id)).limit(1)
    set.status = 201
    return { success: true, data: created }
  }, {
    body: t.Object({
      title:       t.String({ minLength: 3 }),
      description: t.Optional(t.String()),
      itemTypeId:  t.Number(),
      // Optional: defaults to Draft, the only status allowed on create.
      statusId:    t.Optional(t.Number()),
      categoryId:  t.Optional(t.Number()),
      priorityId:  t.Optional(t.Number()),
      impactId:    t.Optional(t.Number()),
      likelihoodId:t.Optional(t.Number()),
      assignedTo:  t.Number(),
      teamId:      t.Optional(t.Number()),
      areaId:      t.Optional(t.Number()),
      dueDate:     t.Optional(t.String()),
    }),
    detail: { tags: ['items'], summary: 'Create new item (idea, problem, or incident)' },
  })

  // ─── PATCH /items/:id ────────────────────────────────────────────────────────
  .patch('/:id', async ({ user, params, body, set }) => {
    requireRole(user, ROLE.CONTRIBUTOR)
    if (!hasUpdateFields(body)) return emptyUpdate(set)
    const expected = parseExpectedUpdatedAt(body.expectedUpdatedAt)
    if (!expected) return missingExpectedUpdatedAt(set)
    const [existing] = await db
      .select()
      .from(items)
      .where(and(eq(items.id, params.id), eq(items.tenantId, user.tenantId)))
      .limit(1)

    if (!existing) {
      set.status = 404
      return { success: false, error: { code: 'NOT_FOUND', message: 'Item not found' } }
    }

    if (existing.archivedAt) {
      set.status = 409
      return { success: false, error: { code: 'ARCHIVED', message: 'Cannot update an archived item' } }
    }

    requireTenant(user, existing.tenantId)

    if (body.assignedTo !== undefined && !(await isActiveTenantMember(user.tenantId, body.assignedTo))) {
      set.status = 422
      return { success: false, error: { code: 'INVALID_ASSIGNEE', message: 'Assigned user is not an active member of this tenant' } }
    }

    if (body.itemTypeId !== undefined && !(await isItemTypeId(body.itemTypeId, user.tenantId))) {
      set.status = 422
      return { success: false, error: { code: 'INVALID_ITEM_TYPE', message: 'Item type not available in this tenant' } }
    }

    if (body.categoryId !== undefined && !(await isCategoryIdForTenant(body.categoryId, user.tenantId))) {
      set.status = 422
      return { success: false, error: { code: 'INVALID_CATEGORY', message: 'Category not available in this tenant' } }
    }

    if (body.priorityId !== undefined && !(await isPriorityId(body.priorityId))) {
      set.status = 422
      return { success: false, error: { code: 'INVALID_PRIORITY', message: 'Invalid priority' } }
    }

    if (body.impactId !== undefined && !(await isImpactId(body.impactId))) {
      set.status = 422
      return { success: false, error: { code: 'INVALID_IMPACT', message: 'Invalid impact' } }
    }

    if (body.likelihoodId !== undefined && !(await isLikelihoodId(body.likelihoodId))) {
      set.status = 422
      return { success: false, error: { code: 'INVALID_LIKELIHOOD', message: 'Invalid likelihood' } }
    }

    if (body.teamId !== undefined && !(await isTenantTeam(user.tenantId, body.teamId))) {
      set.status = 422
      return { success: false, error: { code: 'INVALID_TEAM', message: 'Team not found in this tenant' } }
    }

    if (body.areaId !== undefined && !(await isTenantArea(user.tenantId, body.areaId))) {
      set.status = 422
      return { success: false, error: { code: 'INVALID_AREA', message: 'Area not found in this tenant' } }
    }

    const updates: Record<string, unknown> = { updatedBy: user.sub }
    if (body.itemTypeId  !== undefined) updates.itemTypeId  = body.itemTypeId
    if (body.title       !== undefined) updates.title       = body.title
    if (body.description !== undefined) updates.description = body.description
    if (body.categoryId  !== undefined) updates.categoryId  = body.categoryId
    if (body.priorityId  !== undefined) updates.priorityId  = body.priorityId
    if (body.impactId    !== undefined) updates.impactId    = body.impactId
    if (body.likelihoodId!== undefined) updates.likelihoodId= body.likelihoodId
    if (body.assignedTo  !== undefined) updates.assignedTo  = body.assignedTo
    if (body.teamId      !== undefined) updates.teamId      = body.teamId
    if (body.areaId      !== undefined) updates.areaId      = body.areaId
    if (body.dueDate !== undefined) {
      const parsed = readDateOnly(body.dueDate)
      if (parsed === false) {
        set.status = 422
        return invalidDate('dueDate')
      }
      updates.dueDate = parsed
    }

    if (body.impactId !== undefined || body.likelihoodId !== undefined) {
      updates.riskScore = await scoreRisk(
        (updates.impactId as number | undefined) ?? existing.impactId,
        (updates.likelihoodId as number | undefined) ?? existing.likelihoodId,
      )
    }

    try {
      const updated = await guardedUpdate<typeof items.$inferSelect>({
        table:    items,
        id:       params.id,
        tenantId: user.tenantId,
        expected,
        label:    'Item',
        updates,
        audit: (before, values) => ({
          tenantId:   user.tenantId,
          entityType: ENTITY_TYPE.ITEM,
          entityId:   params.id,
          // ASSIGN when the assignee changed, UPDATE otherwise (full diff kept).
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
      itemTypeId:  t.Number(),
      categoryId:  t.Number(),
      priorityId:  t.Number(),
      impactId:    t.Number(),
      likelihoodId:t.Number(),
      assignedTo:  t.Number(),
      teamId:      t.Number(),
      areaId:      t.Number(),
      dueDate:     t.Union([t.String(), t.Null()]),
      expectedUpdatedAt: t.String(),
    })),
    detail: { tags: ['items'], summary: 'Update item fields (requires expectedUpdatedAt)' },
  })

  // ─── PATCH /items/:id/status ─────────────────────────────────────────────────
  .patch('/:id/status', async ({ user, params, body, set }) => {
    requireRole(user, ROLE.CONTRIBUTOR)
    const expected = optionalExpectedUpdatedAt(body.expectedUpdatedAt)
    if (expected === null) return missingExpectedUpdatedAt(set)
    const [existing] = await db
      .select()
      .from(items)
      .where(and(eq(items.id, params.id), eq(items.tenantId, user.tenantId)))
      .limit(1)

    if (!existing) {
      set.status = 404
      return { success: false, error: { code: 'NOT_FOUND', message: 'Item not found' } }
    }

    if (existing.archivedAt) {
      set.status = 409
      return { success: false, error: { code: 'ARCHIVED', message: 'Cannot change the status of an archived item' } }
    }

    requireTenant(user, existing.tenantId)

    const [fromStatus, toStatus] = await Promise.all([
      db
        .select({ id: lkpStatus.id, code: lkpStatus.code })
        .from(lkpStatus)
        .where(and(eq(lkpStatus.id, existing.statusId), eq(lkpStatus.entityType, 'item')))
        .limit(1),
      db
        .select({ id: lkpStatus.id, code: lkpStatus.code })
        .from(lkpStatus)
        .where(and(eq(lkpStatus.id, body.toStatusId), eq(lkpStatus.entityType, 'item')))
        .limit(1),
    ])

    const currentStatus = fromStatus[0]
    const targetStatus = toStatus[0]

    if (!currentStatus || !targetStatus) {
      set.status = 422
      return { success: false, error: { code: 'INVALID_STATUS', message: 'Invalid item status transition payload' } }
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

    // Validate status transition by loading current and new status codes
    // We need the code strings for transition validation.
    // body.statusCode = the target status code (e.g. 'accepted')
    const allowedNext = ITEM_STATUS_TRANSITIONS[currentStatus.code ?? ''] ?? []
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
      const updated = await guardedUpdate<typeof items.$inferSelect>({
        table:    items,
        id:       params.id,
        tenantId: user.tenantId,
        expected: expected ?? null,
        label:    'Item',
        updates: (before) => {
          if (before.statusId !== existing.statusId) throw staleStatus()
          return {
            statusId:  targetStatus.id,
            updatedBy: user.sub,
            ...itemLifecycle(currentStatus.code, targetStatus.code),
          }
        },
        audit: () => ({
          tenantId:   user.tenantId,
          entityType: ENTITY_TYPE.ITEM,
          entityId:   params.id,
          action:     AUDIT_ACTION.STATUS_CHANGE,
          actorId:    user.sub,
          diff:       { status: [currentStatus.code, targetStatus.code] },
          meta:       body.note ? { note: body.note } : undefined,
        }),
      })
      return { success: true, data: updated }
    } catch (err) {
      return writeConflictResponse(err, set)
    }
  }, {
    params: t.Object({ id: t.Numeric() }),
    body: t.Object({
      toStatusId:      t.Number(),
      toStatusCode:    t.String(),
      fromStatusCode:  t.String(),
      note:            t.Optional(t.String()),
      expectedUpdatedAt: t.Optional(t.String()),
    }),
    detail: { tags: ['items'], summary: 'Transition item status (validates allowed transitions)' },
  })

  // ─── DELETE /items/:id — soft archive only ───────────────────────────────────
  .delete('/:id', async ({ user, params, set }) => {
    requireRole(user, ROLE.MANAGER)
    const [existing] = await db
      .select()
      .from(items)
      .where(and(eq(items.id, params.id), eq(items.tenantId, user.tenantId)))
      .limit(1)

    if (!existing) {
      set.status = 404
      return { success: false, error: { code: 'NOT_FOUND', message: 'Item not found' } }
    }

    if (existing.archivedAt) {
      return { success: true, data: { message: 'Already archived' } }
    }

    requireTenant(user, existing.tenantId)

    await withTransaction(async () => {
      await db.update(items)
        .set({ archivedAt: new Date(), archivedBy: user.sub })
        .where(eq(items.id, params.id))

      await writeAudit({
        tenantId:   user.tenantId,
        entityType: ENTITY_TYPE.ITEM,
        entityId:   params.id,
        action:     AUDIT_ACTION.DELETE,
        actorId:    user.sub,
      })
    })

    return { success: true, data: { message: 'Item archived' } }
  }, {
    params: t.Object({ id: t.Numeric() }),
    detail: { tags: ['items'], summary: 'Archive item (soft delete — reversible)' },
  })

  // ─── GET /items/:id/history ──────────────────────────────────────────────────
  .get('/:id/history', async ({ user, params, set }) => {
    // Verify item belongs to tenant
    const [item] = await db
      .select({ id: items.id, tenantId: items.tenantId })
      .from(items)
      .where(and(eq(items.id, params.id), eq(items.tenantId, user.tenantId)))
      .limit(1)

    if (!item) {
      set.status = 404
      return { success: false, error: { code: 'NOT_FOUND', message: 'Item not found' } }
    }

    requireTenant(user, item.tenantId)

    const history = await db
      .select({
        id:         auditLog.id,
        tenantId:   auditLog.tenantId,
        entityType: auditLog.entityType,
        entityId:   auditLog.entityId,
        action:     auditLog.action,
        changedBy:  auditLog.changedBy,
        changedAt:  auditLog.changedAt,
        oldValues:  auditLog.oldValues,
        newValues:  auditLog.newValues,
        diff:       auditLog.diff,
        ipAddress:  auditLog.ipAddress,
        userAgent:  auditLog.userAgent,
        sessionId:  auditLog.sessionId,
        note:       auditLog.note,
        // The actor's name, also for users no longer in the active user list.
        changedByName: sql<string | null>`(
          SELECT TRIM(CONCAT(actor.first_name, ' ', actor.last_name))
          FROM users AS actor WHERE actor.id = audit_log.changed_by LIMIT 1
        )`,
      })
      .from(auditLog)
      .where(and(
        eq(auditLog.tenantId,   user.tenantId),
        eq(auditLog.entityType, ENTITY_TYPE.ITEM),
        eq(auditLog.entityId,   params.id),
      ))
      .orderBy(desc(auditLog.changedAt))

    // ip / userAgent are personal data: only admins see them.
    const canSeeClient = roleRank(user.roleCode) >= roleRank(ROLE.ADMIN)
    const data = canSeeClient
      ? history
      : history.map(({ ipAddress: _ip, userAgent: _ua, sessionId: _sid, ...rest }) => rest)
    return { success: true, data }
  }, {
    params: t.Object({ id: t.Numeric() }),
    detail: { tags: ['items'], summary: 'Full audit history for an item' },
  })
