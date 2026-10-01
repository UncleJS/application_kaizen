import { Elysia, t } from 'elysia'
import { db, insertAndGetId, withTransaction } from '../lib/db'
import { writeAudit, buildDiff } from '../lib/audit'
import { authGuard, requireTenant, requireRole } from '../middleware/auth'
import { rca, rcaWhys, rcaContributors } from '@kaizen/db'
import { eq, and, desc, count, isNull, or } from 'drizzle-orm'
import { likeContains } from '../lib/search'
import { AUDIT_ACTION, ENTITY_TYPE, DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE, ROLE } from '@kaizen/shared'
import { isActiveTenantMember, isRcaCategoryId, isRcaMethodId, isTenantItem, statusForEntity } from '../lib/tenant-validation'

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

    const [rows, [{ total }]] = await Promise.all([
      db.select().from(rca).where(where).orderBy(desc(rca.createdAt)).limit(pageSize).offset(offset),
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

    if (!(await statusForEntity(body.statusId, 'rca'))) {
      set.status = 422
      return { success: false, error: { code: 'INVALID_STATUS', message: 'Invalid RCA status' } }
    }

    const id = await withTransaction(async () => {
      const id = await insertAndGetId(rca, {
        tenantId:         user.tenantId,
        itemId:           body.itemId,
        name:             body.name,
        problemStatement: body.problemStatement,
        methodId:         body.methodId,
        statusId:         body.statusId,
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
      statusId:         t.Number(),
      assignedTo:       t.Number(),
      notes:            t.Optional(t.String()),
    }),
    detail: { tags: ['rca'], summary: 'Create a new RCA record' },
  })

  // ─── PATCH /rca/:id ──────────────────────────────────────────────────────────
  .patch('/:id', async ({ user, params, body, set }) => {
    requireRole(user, ROLE.CONTRIBUTOR)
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

    if (body.statusId !== undefined && !(await statusForEntity(body.statusId, 'rca'))) {
      set.status = 422
      return { success: false, error: { code: 'INVALID_STATUS', message: 'Invalid RCA status' } }
    }

    const updates: Record<string, unknown> = { updatedBy: user.sub }
    if (body.name             !== undefined) updates.name             = body.name
    if (body.problemStatement !== undefined) updates.problemStatement = body.problemStatement
    if (body.notes            !== undefined) updates.notes            = body.notes
    if (body.itemId           !== undefined) updates.itemId           = body.itemId
    if (body.assignedTo       !== undefined) updates.assignedTo       = body.assignedTo
    if (body.methodId         !== undefined) updates.methodId         = body.methodId
    if (body.statusId         !== undefined) updates.statusId         = body.statusId

    await withTransaction(async () => {
      await db.update(rca).set(updates as any).where(eq(rca.id, params.id))

      const diff = buildDiff(existing as any, updates)
      await writeAudit({
        tenantId:   user.tenantId,
        entityType: ENTITY_TYPE.RCA,
        entityId:   params.id,
        action:     AUDIT_ACTION.UPDATE,
        actorId:    user.sub,
        diff,
      })
    })

    const [updated] = await db.select().from(rca).where(eq(rca.id, params.id)).limit(1)
    return { success: true, data: updated }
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
    })),
    detail: { tags: ['rca'], summary: 'Update RCA fields' },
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
    const [existing] = await db
      .select({ id: rca.id, archivedAt: rca.archivedAt })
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

    // Soft-archive the existing chain, then insert the new one (archive-only)
    await withTransaction(async () => {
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
    })

    const whys = await db.select().from(rcaWhys)
      .where(and(eq(rcaWhys.rcaId, params.id), isNull(rcaWhys.archivedAt)))
      .orderBy(rcaWhys.step)
    return { success: true, data: whys }
  }, {
    params: t.Object({ id: t.Numeric() }),
    body: t.Object({
      whys: t.Array(t.Object({
        why:     t.String({ minLength: 3 }),
        because: t.Optional(t.String()),
      }), { maxItems: 5 }),
    }),
    detail: { tags: ['rca'], summary: 'Replace 5-Whys chain for an RCA (max 5 steps)' },
  })

  // ─── Fishbone: PUT /rca/:id/contributors — replace all factors ───────────────
  .put('/:id/contributors', async ({ user, params, body, set }) => {
    requireRole(user, ROLE.CONTRIBUTOR)
    const [existing] = await db
      .select({ id: rca.id, archivedAt: rca.archivedAt })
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

    for (const contributor of body.contributors) {
      if (!(await isRcaCategoryId(contributor.categoryId, user.tenantId))) {
        set.status = 422
        return { success: false, error: { code: 'INVALID_CATEGORY', message: 'RCA category not available in this tenant' } }
      }
    }

    // Soft-archive the previous contributor set, then insert the new one
    await withTransaction(async () => {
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
    })

    const contributors = await db.select().from(rcaContributors)
      .where(and(eq(rcaContributors.rcaId, params.id), isNull(rcaContributors.archivedAt)))
    return { success: true, data: contributors }
  }, {
    params: t.Object({ id: t.Numeric() }),
    body: t.Object({
      contributors: t.Array(t.Object({
        categoryId:  t.Number(),
        factor:      t.String({ minLength: 3 }),
        isRootCause: t.Optional(t.Boolean()),
      })),
    }),
    detail: { tags: ['rca'], summary: 'Replace fishbone contributing factors for an RCA' },
  })
