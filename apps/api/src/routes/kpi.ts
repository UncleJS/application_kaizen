import { Elysia, t } from 'elysia'
import { db, insertAndGetId, withTransaction } from '../lib/db'
import { writeAudit, buildDiff } from '../lib/audit'
import { authGuard, requireTenant, requireRole } from '../middleware/auth'
import { kpis, kpiEntries } from '@kaizen/db'
import { eq, and, desc, count, isNull } from 'drizzle-orm'
import { likeContains } from '../lib/search'
import { AUDIT_ACTION, ENTITY_TYPE, DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE, ROLE } from '@kaizen/shared'
import { isActiveTenantMember, isTenantArea, isTenantTeam } from '../lib/tenant-validation'
import { invalidDate, readDateOnly } from '../lib/dates'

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

    const [rows, [{ total }]] = await Promise.all([
      db.select().from(kpis).where(where).orderBy(kpis.name).limit(pageSize).offset(offset),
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

    const id = await withTransaction(async () => {
      const id = await insertAndGetId(kpis, {
        tenantId:      user.tenantId,
        name:          body.name,
        description:   body.description,
        unit:          body.unit,
        targetValue:   body.targetValue,
        baselineValue: body.baselineValue,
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
      targetValue:   t.Optional(t.String()),
      baselineValue: t.Optional(t.String()),
      direction:     t.Optional(t.Union([t.Literal('higher_better'), t.Literal('lower_better')])),
      areaId:        t.Optional(t.Number()),
      teamId:        t.Optional(t.Number()),
    }),
    detail: { tags: ['kpi'], summary: 'Create a new KPI definition' },
  })

  // ─── PATCH /kpis/:id ─────────────────────────────────────────────────────────
  .patch('/:id', async ({ user, params, body, set }) => {
    requireRole(user, ROLE.CONTRIBUTOR)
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
    const fields = ['name', 'description', 'unit', 'targetValue', 'baselineValue', 'direction', 'areaId', 'teamId', 'assignedTo', 'isActive'] as const
    for (const f of fields) {
      if (body[f] !== undefined) updates[f] = body[f]
    }

    await withTransaction(async () => {
      await db.update(kpis).set(updates as any).where(eq(kpis.id, params.id))

      const diff = buildDiff(existing as any, updates)
      await writeAudit({
        tenantId:   user.tenantId,
        entityType: ENTITY_TYPE.KPI,
        entityId:   params.id,
        action:     AUDIT_ACTION.UPDATE,
        actorId:    user.sub,
        diff,
      })
    })

    const [updated] = await db.select().from(kpis).where(eq(kpis.id, params.id)).limit(1)
    return { success: true, data: updated }
  }, {
    params: t.Object({ id: t.Numeric() }),
    body: t.Partial(t.Object({
      name:          t.String(),
      description:   t.String(),
      unit:          t.String(),
      targetValue:   t.String(),
      baselineValue: t.String(),
      direction:     t.Union([t.Literal('higher_better'), t.Literal('lower_better')]),
      areaId:        t.Union([t.Number(), t.Null()]),
      teamId:        t.Union([t.Number(), t.Null()]),
      assignedTo:    t.Number(),
      isActive:      t.Boolean(),
    })),
    detail: { tags: ['kpi'], summary: 'Update KPI definition' },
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

    const id = await withTransaction(async () => {
      const id = await insertAndGetId(kpiEntries, {
        kpiId:      params.id,
        tenantId:   user.tenantId,
        value:      body.value,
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
      value:      t.String(),
      recordedAt: t.String(),
      note:       t.Optional(t.String()),
    }),
    detail: { tags: ['kpi'], summary: 'Add a data point to a KPI' },
  })
