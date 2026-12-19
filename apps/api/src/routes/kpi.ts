import { Elysia, t } from 'elysia'
import { db, insertAndGetId, withTransaction } from '../lib/db'
import { writeAudit, buildDiff } from '../lib/audit'
import { authGuard, requireTenant, requireRole } from '../middleware/auth'
import { kpis, kpiEntries } from '@kaizen/db'
import { eq, and, desc, count, isNull } from 'drizzle-orm'
import { likeContains } from '../lib/search'
import { buildOrderBy } from '../lib/sort'
import { AUDIT_ACTION, ENTITY_TYPE, DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE, ROLE, ERROR_CODE } from '@kaizen/shared'
import { isActiveTenantMember, isTenantArea, isTenantTeam } from '../lib/tenant-validation'
import { invalidDate, readDateOnly } from '../lib/dates'
import { invalidNumber, readDecimal } from '../lib/numbers'
import {
  emptyUpdate,
  guardedUpdate,
  hasUpdateFields,
  missingExpectedUpdatedAt,
  parseExpectedUpdatedAt,
  writeConflictResponse,
  WriteConflict,
} from '../lib/concurrency'

export const kpiRoutes = new Elysia({ prefix: '/kpis' })
  .use(authGuard)

  // ─── GET /kpis ────────────────────────────────────────────────────────────────
  .get('/', async ({ user, query }) => {
    const page     = Math.max(1, query.page ?? 1)
    const pageSize = Math.min(MAX_PAGE_SIZE, Math.max(1, query.pageSize ?? DEFAULT_PAGE_SIZE))
    const offset   = (page - 1) * pageSize
    const conditions = [
      eq(kpis.tenantId, user.tenantId),
      isNull(kpis.archivedAt),
    ]
    if (query.areaId) conditions.push(eq(kpis.areaId, query.areaId))
    if (query.teamId) conditions.push(eq(kpis.teamId, query.teamId))
    if (query.search?.trim()) conditions.push(likeContains(kpis.name, query.search.trim()))
    const where = and(...conditions)

    // Server-side sort over the whole result set; id keeps paging stable.
    const sortCols = {
      name:      () => [kpis.name],
      unit:      () => [kpis.unit],
      direction: () => [kpis.direction],
      target:    () => [kpis.targetValue],
      baseline:  () => [kpis.baselineValue],
      updated:   () => [kpis.updatedAt],
    } as const
    const orderBy = query.sort
      ? buildOrderBy([...sortCols[query.sort]()], query.order, kpis.id)
      : [kpis.name]

    const [rows, [{ total }]] = await Promise.all([
      db.select().from(kpis).where(where).orderBy(...orderBy).limit(pageSize).offset(offset),
      db.select({ total: count() }).from(kpis).where(where),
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
      areaId:   t.Optional(t.Numeric()),
      teamId:   t.Optional(t.Numeric()),
      search:   t.Optional(t.String()),
      sort:     t.Optional(t.Union([
        t.Literal('name'), t.Literal('unit'), t.Literal('direction'), t.Literal('target'), t.Literal('baseline'), t.Literal('updated'),
      ])),
      order:    t.Optional(t.Union([t.Literal('asc'), t.Literal('desc')])),
    }),
    detail: { tags: ['kpi'], summary: 'List KPIs for tenant' },
  })

  // ─── GET /kpis/:id ────────────────────────────────────────────────────────────
  .get('/:id', async ({ user, params, set }) => {
    const [row] = await db
      .select()
      .from(kpis)
      .where(and(eq(kpis.id, params.id), eq(kpis.tenantId, user.tenantId)))
      .limit(1)

    if (!row) {
      set.status = 404
      return { success: false, error: { code: 'NOT_FOUND', message: 'KPI not found' } }
    }

    requireTenant(user, row.tenantId)

    return { success: true, data: row }
  }, {
    params: t.Object({ id: t.Numeric() }),
    detail: { tags: ['kpi'], summary: 'Get KPI by ID' },
  })

  // ─── POST /kpis ───────────────────────────────────────────────────────────────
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

    const targetValue = readDecimal(body.targetValue)
    if (targetValue === false) { set.status = 422; return invalidNumber('targetValue') }
    const baselineValue = readDecimal(body.baselineValue)
    if (baselineValue === false) { set.status = 422; return invalidNumber('baselineValue') }

    const id = await withTransaction(async () => {
      const id = await insertAndGetId(kpis, {
        tenantId:      user.tenantId,
        name:          body.name,
        description:   body.description,
        unit:          body.unit,
        targetValue:   targetValue ?? undefined,
        baselineValue: baselineValue ?? undefined,
        direction:     body.direction ?? 'higher_better',
        areaId:        body.areaId,
        teamId:        body.teamId,
        assignedTo:    body.assignedTo,
        createdBy:     user.sub,
      })

      await writeAudit({
        tenantId:   user.tenantId,
        entityType: ENTITY_TYPE.KPI,
        entityId:   id,
        action:     AUDIT_ACTION.INSERT,
        actorId:    user.sub,
      })
      return id
    })

    const [created] = await db.select().from(kpis).where(eq(kpis.id, id)).limit(1)
    set.status = 201
    return { success: true, data: created }
  }, {
    body: t.Object({
      name:          t.String({ minLength: 2 }),
      assignedTo:    t.Number(),
      description:   t.Optional(t.String()),
      unit:          t.Optional(t.String()),
      targetValue:   t.Optional(t.Union([t.Number(), t.String()])),
      baselineValue: t.Optional(t.Union([t.Number(), t.String()])),
      direction:     t.Optional(t.Union([t.Literal('higher_better'), t.Literal('lower_better')])),
      areaId:        t.Optional(t.Number()),
      teamId:        t.Optional(t.Number()),
    }),
    detail: { tags: ['kpi'], summary: 'Create a new KPI definition' },
  })

  // ─── PATCH /kpis/:id ─────────────────────────────────────────────────────────
  .patch('/:id', async ({ user, params, body, set }) => {
    requireRole(user, ROLE.CONTRIBUTOR)
    if (!hasUpdateFields(body)) return emptyUpdate(set)
    const expected = parseExpectedUpdatedAt(body.expectedUpdatedAt)
    if (!expected) return missingExpectedUpdatedAt(set)
    const [existing] = await db
      .select()
      .from(kpis)
      .where(and(eq(kpis.id, params.id), eq(kpis.tenantId, user.tenantId)))
      .limit(1)

    if (!existing) {
      set.status = 404
      return { success: false, error: { code: 'NOT_FOUND', message: 'KPI not found' } }
    }

    if (existing.archivedAt) {
      set.status = 409
      return { success: false, error: { code: 'ARCHIVED', message: 'Cannot update an archived KPI' } }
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

    const updates: Record<string, unknown> = { updatedBy: user.sub }
    const fields = ['name', 'description', 'unit', 'direction', 'areaId', 'teamId', 'assignedTo', 'isActive'] as const
    for (const f of fields) {
      if (body[f] !== undefined) updates[f] = body[f]
    }
    for (const f of ['targetValue', 'baselineValue'] as const) {
      const value = readDecimal(body[f])
      if (value === false) { set.status = 422; return invalidNumber(f) }
      if (value !== undefined) updates[f] = value
    }

    try {
      const updated = await guardedUpdate<typeof kpis.$inferSelect>({
        table:    kpis,
        id:       params.id,
        tenantId: user.tenantId,
        expected,
        label:    'KPI',
        updates,
        audit: (before, values) => ({
          tenantId:   user.tenantId,
          entityType: ENTITY_TYPE.KPI,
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
      name:          t.String(),
      description:   t.String(),
      unit:          t.String(),
      targetValue:   t.Union([t.Number(), t.String(), t.Null()]),
      baselineValue: t.Union([t.Number(), t.String(), t.Null()]),
      direction:     t.Union([t.Literal('higher_better'), t.Literal('lower_better')]),
      areaId:        t.Union([t.Number(), t.Null()]),
      teamId:        t.Union([t.Number(), t.Null()]),
      assignedTo:    t.Number(),
      isActive:      t.Boolean(),
      expectedUpdatedAt: t.String(),
    })),
    detail: { tags: ['kpi'], summary: 'Update KPI definition (requires expectedUpdatedAt)' },
  })

  // ─── DELETE /kpis/:id — soft archive ─────────────────────────────────────────
  .delete('/:id', async ({ user, params, set }) => {
    requireRole(user, ROLE.MANAGER)
    const [existing] = await db
      .select()
      .from(kpis)
      .where(and(eq(kpis.id, params.id), eq(kpis.tenantId, user.tenantId)))
      .limit(1)

    if (!existing) {
      set.status = 404
      return { success: false, error: { code: 'NOT_FOUND', message: 'KPI not found' } }
    }

    requireTenant(user, existing.tenantId)

    if (existing.archivedAt) return { success: true, data: { message: 'Already archived' } }

    await withTransaction(async () => {
      await db.update(kpis)
        .set({ archivedAt: new Date(), archivedBy: user.sub })
        .where(eq(kpis.id, params.id))

      await writeAudit({
        tenantId:   user.tenantId,
        entityType: ENTITY_TYPE.KPI,
        entityId:   params.id,
        action:     AUDIT_ACTION.DELETE,
        actorId:    user.sub,
      })
    })

    return { success: true, data: { message: 'KPI archived' } }
  }, {
    params: t.Object({ id: t.Numeric() }),
    detail: { tags: ['kpi'], summary: 'Archive KPI (soft delete)' },
  })

  // ─── GET /kpis/:id/entries ────────────────────────────────────────────────────
  .get('/:id/entries', async ({ user, params, query, set }) => {
    const [kpi] = await db
      .select({ id: kpis.id, tenantId: kpis.tenantId })
      .from(kpis)
      .where(and(eq(kpis.id, params.id), eq(kpis.tenantId, user.tenantId)))
      .limit(1)

    if (!kpi) {
      set.status = 404
      return { success: false, error: { code: 'NOT_FOUND', message: 'KPI not found' } }
    }

    requireTenant(user, kpi.tenantId)

    const page     = Math.max(1, query.page     ?? 1)
    const pageSize = Math.min(MAX_PAGE_SIZE, Math.max(1, query.pageSize ?? DEFAULT_PAGE_SIZE))
    const offset   = (page - 1) * pageSize

    const where = and(
      eq(kpiEntries.kpiId,    params.id),
      eq(kpiEntries.tenantId, user.tenantId),
      isNull(kpiEntries.archivedAt),
    )

    const [rows, [{ total }]] = await Promise.all([
      db.select().from(kpiEntries).where(where).orderBy(desc(kpiEntries.recordedAt)).limit(pageSize).offset(offset),
      db.select({ total: count() }).from(kpiEntries).where(where),
    ])

    return {
      success: true,
      data: rows,
      pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) },
    }
  }, {
    params: t.Object({ id: t.Numeric() }),
    query: t.Object({
      page:     t.Optional(t.Numeric()),
      pageSize: t.Optional(t.Numeric()),
    }),
    detail: { tags: ['kpi'], summary: 'List data entries for a KPI' },
  })

  // ─── POST /kpis/:id/entries ───────────────────────────────────────────────────
  .post('/:id/entries', async ({ user, params, body, set }) => {
    requireRole(user, ROLE.CONTRIBUTOR)
    const [kpi] = await db
      .select({ id: kpis.id, tenantId: kpis.tenantId, assignedTo: kpis.assignedTo, archivedAt: kpis.archivedAt })
      .from(kpis)
      .where(and(eq(kpis.id, params.id), eq(kpis.tenantId, user.tenantId)))
      .limit(1)

    if (!kpi) {
      set.status = 404
      return { success: false, error: { code: 'NOT_FOUND', message: 'KPI not found' } }
    }

    requireTenant(user, kpi.tenantId)

    if (kpi.archivedAt) {
      set.status = 409
      return { success: false, error: { code: 'ARCHIVED', message: 'Cannot add an entry to an archived KPI' } }
    }

    const recordedAt = readDateOnly(body.recordedAt)
    if (recordedAt === false || recordedAt === null) {
      set.status = 422
      return invalidDate('recordedAt')
    }

    const value = readDecimal(body.value)
    if (value === false || value === null || value === undefined) {
      set.status = 422
      return invalidNumber('value')
    }

    const id = await withTransaction(async () => {
      const id = await insertAndGetId(kpiEntries, {
        kpiId:      params.id,
        tenantId:   user.tenantId,
        value,
        note:       body.note,
        recordedAt,
        createdBy:  user.sub,
      })

      await writeAudit({
        tenantId:   user.tenantId,
        entityType: ENTITY_TYPE.KPI_ENTRY,
        entityId:   id,
        action:     AUDIT_ACTION.INSERT,
        actorId:    user.sub,
      })
      return id
    })

    const [created] = await db.select().from(kpiEntries).where(eq(kpiEntries.id, id)).limit(1)
    set.status = 201
    return { success: true, data: created }
  }, {
    params: t.Object({ id: t.Numeric() }),
    body: t.Object({
      value:      t.Union([t.Number(), t.String()]),
      recordedAt: t.String(),
      note:       t.Optional(t.String()),
    }),
    detail: { tags: ['kpi'], summary: 'Add a data point to a KPI' },
  })

  // ─── PATCH /kpis/:id/entries/:entryId — correct a data point ────────────────
  .patch('/:id/entries/:entryId', async ({ user, params, body, set }) => {
    requireRole(user, ROLE.CONTRIBUTOR)
    if (!hasUpdateFields(body)) return emptyUpdate(set)
    const expected = parseExpectedUpdatedAt(body.expectedUpdatedAt)
    if (!expected) return missingExpectedUpdatedAt(set)

    const [kpi] = await db
      .select({ id: kpis.id, tenantId: kpis.tenantId, archivedAt: kpis.archivedAt })
      .from(kpis)
      .where(and(eq(kpis.id, params.id), eq(kpis.tenantId, user.tenantId)))
      .limit(1)

    if (!kpi) {
      set.status = 404
      return { success: false, error: { code: 'NOT_FOUND', message: 'KPI not found' } }
    }

    requireTenant(user, kpi.tenantId)

    if (kpi.archivedAt) {
      set.status = 409
      return { success: false, error: { code: 'ARCHIVED', message: 'Cannot edit an entry of an archived KPI' } }
    }

    const updates: Record<string, unknown> = { updatedBy: user.sub }
    if (body.value !== undefined) {
      const value = readDecimal(body.value)
      if (value === false || value === null || value === undefined) {
        set.status = 422
        return invalidNumber('value')
      }
      updates.value = value
    }
    if (body.recordedAt !== undefined) {
      const recordedAt = readDateOnly(body.recordedAt)
      if (recordedAt === false || recordedAt === null) {
        set.status = 422
        return invalidDate('recordedAt')
      }
      updates.recordedAt = recordedAt
    }
    if (body.note !== undefined) {
      // '' or null clears the note.
      updates.note = body.note === null || body.note.trim() === '' ? null : body.note
    }

    try {
      const updated = await guardedUpdate<typeof kpiEntries.$inferSelect>({
        table:    kpiEntries,
        id:       params.entryId,
        tenantId: user.tenantId,
        expected,
        label:    'KPI entry',
        updates,
        beforeWrite: (before) => {
          if (before.kpiId !== params.id) {
            throw new WriteConflict(404, ERROR_CODE.NOT_FOUND, 'KPI entry not found')
          }
        },
        audit: (before, values) => ({
          tenantId:   user.tenantId,
          entityType: ENTITY_TYPE.KPI_ENTRY,
          entityId:   params.entryId,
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
    params: t.Object({ id: t.Numeric(), entryId: t.Numeric() }),
    body: t.Partial(t.Object({
      value:      t.Union([t.Number(), t.String()]),
      recordedAt: t.String(),
      note:       t.Union([t.String(), t.Null()]),
      expectedUpdatedAt: t.String(),
    })),
    detail: { tags: ['kpi'], summary: 'Correct a KPI data point: value, recordedAt (yyyy-MM-dd), note (CONTRIBUTOR+, requires expectedUpdatedAt)' },
  })

  // ─── DELETE /kpis/:id/entries/:entryId — soft archive ───────────────────────
  .delete('/:id/entries/:entryId', async ({ user, params, set }) => {
    requireRole(user, ROLE.MANAGER)
    const [entry] = await db
      .select()
      .from(kpiEntries)
      .where(and(
        eq(kpiEntries.id, params.entryId),
        eq(kpiEntries.kpiId, params.id),
        eq(kpiEntries.tenantId, user.tenantId),
      ))
      .limit(1)

    if (!entry) {
      set.status = 404
      return { success: false, error: { code: 'NOT_FOUND', message: 'KPI entry not found' } }
    }

    requireTenant(user, entry.tenantId)

    if (entry.archivedAt) return { success: true, data: { message: 'Already archived' } }

    await withTransaction(async () => {
      await db.update(kpiEntries)
        .set({ archivedAt: new Date(), archivedBy: user.sub })
        .where(eq(kpiEntries.id, params.entryId))

      await writeAudit({
        tenantId:   user.tenantId,
        entityType: ENTITY_TYPE.KPI_ENTRY,
        entityId:   params.entryId,
        action:     AUDIT_ACTION.DELETE,
        actorId:    user.sub,
      })
    })

    return { success: true, data: { message: 'KPI entry archived' } }
  }, {
    params: t.Object({ id: t.Numeric(), entryId: t.Numeric() }),
    detail: { tags: ['kpi'], summary: 'Archive a KPI data point (soft delete, MANAGER+)' },
  })
