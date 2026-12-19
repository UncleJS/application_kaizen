import { Elysia, t } from 'elysia'
import { db, insertAndGetId, withTransaction } from '../lib/db'
import { authGuard, requireTenant, requireRole } from '../middleware/auth'
import { auditTemplates, auditTemplateItems } from '@kaizen/db'
import { eq, and, isNull, count, or } from 'drizzle-orm'
import { likeContains } from '../lib/search'
import { areaName, buildOrderBy } from '../lib/sort'
import { AUDIT_ACTION, DEFAULT_PAGE_SIZE, ENTITY_TYPE, MAX_PAGE_SIZE, ROLE } from '@kaizen/shared'
import { writeAudit, buildDiff } from '../lib/audit'
import { emptyUpdate, hasUpdateFields } from '../lib/concurrency'
import { isTenantArea, areSPillarIds } from '../lib/tenant-validation'

// 5S audit *template* routes — mounted under `/audit-checklists`. Splits the
// previous 650-line audit-checklists.ts in two; see also audit-run-routes.ts.
export const auditTemplateRoutes = new Elysia({ prefix: '/audit-checklists' })
  .use(authGuard)

  // ─── GET /audit-checklists/templates ─────────────────────────────────────────
  .get('/templates', async ({ user, query }) => {
    const page     = Math.max(1, query.page ?? 1)
    const pageSize = Math.min(MAX_PAGE_SIZE, Math.max(1, query.pageSize ?? DEFAULT_PAGE_SIZE))
    const offset   = (page - 1) * pageSize
    const conditions = [
      eq(auditTemplates.tenantId, user.tenantId),
      isNull(auditTemplates.archivedAt),
    ]
    if (query.areaId) conditions.push(eq(auditTemplates.areaId, query.areaId))
    if (query.search?.trim()) {
      const term = query.search.trim()
      const match = or(
        likeContains(auditTemplates.name, term),
        likeContains(auditTemplates.description, term),
      )
      if (match) conditions.push(match)
    }
    const where = and(...conditions)

    // Server-side sort over the whole result set; id keeps paging stable.
    const sortCols = {
      name:        () => [auditTemplates.name],
      description: () => [auditTemplates.description],
      area:        () => [areaName(auditTemplates.areaId)],
      active:      () => [auditTemplates.isActive],
      updated:     () => [auditTemplates.updatedAt],
    } as const
    const orderBy = query.sort
      ? buildOrderBy([...sortCols[query.sort]()], query.order, auditTemplates.id)
      : [auditTemplates.name]

    const [rows, [{ total }]] = await Promise.all([
      db.select().from(auditTemplates).where(where).orderBy(...orderBy).limit(pageSize).offset(offset),
      db.select({ total: count() }).from(auditTemplates).where(where),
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
      search:   t.Optional(t.String()),
      sort:     t.Optional(t.Union([
        t.Literal('name'), t.Literal('description'), t.Literal('area'), t.Literal('active'), t.Literal('updated'),
      ])),
      order:    t.Optional(t.Union([t.Literal('asc'), t.Literal('desc')])),
    }),
    detail: { tags: ['audit'], summary: 'List 5S audit templates' },
  })

  // ─── GET /audit-checklists/templates/:id ─────────────────────────────────────
  .get('/templates/:id', async ({ user, params, set }) => {
    const [row] = await db
      .select()
      .from(auditTemplates)
      .where(and(eq(auditTemplates.id, params.id), eq(auditTemplates.tenantId, user.tenantId)))
      .limit(1)

    if (!row) {
      set.status = 404
      return { success: false, error: { code: 'NOT_FOUND', message: 'Template not found' } }
    }

    requireTenant(user, row.tenantId)

    const items = await db
      .select()
      .from(auditTemplateItems)
      .where(and(
        eq(auditTemplateItems.templateId, params.id),
        eq(auditTemplateItems.isActive, true),
      ))
      .orderBy(auditTemplateItems.sortOrder)

    return { success: true, data: { ...row, items } }
  }, {
    params: t.Object({ id: t.Numeric() }),
    detail: { tags: ['audit'], summary: 'Get template with checklist items' },
  })

  // ─── POST /audit-checklists/templates ────────────────────────────────────────
  .post('/templates', async ({ user, body, set }) => {
    requireRole(user, ROLE.CONTRIBUTOR)

    if (body.areaId !== undefined && !(await isTenantArea(user.tenantId, body.areaId))) {
      set.status = 422
      return { success: false, error: { code: 'INVALID_AREA', message: 'Area not found in this tenant' } }
    }

    if (body.items && !(await areSPillarIds(body.items.map((item) => item.sPillarId)))) {
      set.status = 422
      return { success: false, error: { code: 'INVALID_PILLAR', message: '5S pillar not found' } }
    }

    const id = await withTransaction(async () => {
      const id = await insertAndGetId(auditTemplates, {
        tenantId:    user.tenantId,
        name:        body.name,
        description: body.description,
        areaId:      body.areaId,
        createdBy:   user.sub,
      })

      if (body.items && body.items.length > 0) {
        await db.insert(auditTemplateItems).values(
          body.items.map((item, i) => ({
            templateId: id,
            sPillarId:  item.sPillarId,
            question:   item.question,
            guidance:   item.guidance,
            maxScore:   item.maxScore ?? 5,
            sortOrder:  i,
          }))
        )
      }
      await writeAudit({
        tenantId: user.tenantId, entityType: ENTITY_TYPE.AUDIT_TEMPLATE, entityId: id,
        action: AUDIT_ACTION.INSERT, actorId: user.sub,
        diff: body.items ? { items: [null, body.items.length] } : undefined,
      })
      return id
    })

    const [created] = await db.select().from(auditTemplates).where(eq(auditTemplates.id, id)).limit(1)
    set.status = 201
    return { success: true, data: created }
  }, {
    body: t.Object({
      name:        t.String({ minLength: 3 }),
      description: t.Optional(t.String()),
      areaId:      t.Optional(t.Number()),
      items:       t.Optional(t.Array(t.Object({
        sPillarId: t.Number(),
        question:  t.String({ minLength: 5 }),
        guidance:  t.Optional(t.String()),
        // Positive whole number: scores are integers 0..maxScore.
        maxScore:  t.Optional(t.Integer({ minimum: 1, maximum: 100 })),
      }))),
    }),
    detail: { tags: ['audit'], summary: 'Create 5S audit template with optional checklist items' },
  })

  // ─── PATCH /audit-checklists/templates/:id — update template + checklist ────
  .patch('/templates/:id', async ({ user, params, body, set }) => {
    requireRole(user, ROLE.CONTRIBUTOR)
    if (!hasUpdateFields(body as Record<string, unknown>, [])) return emptyUpdate(set)

    const [existing] = await db
      .select()
      .from(auditTemplates)
      .where(and(eq(auditTemplates.id, params.id), eq(auditTemplates.tenantId, user.tenantId)))
      .limit(1)

    if (!existing) {
      set.status = 404
      return { success: false, error: { code: 'NOT_FOUND', message: 'Template not found' } }
    }

    requireTenant(user, existing.tenantId)

    if (existing.archivedAt) {
      set.status = 409
      return { success: false, error: { code: 'ARCHIVED', message: 'Cannot update an archived template' } }
    }

    if (body.areaId !== undefined && body.areaId !== null && !(await isTenantArea(user.tenantId, body.areaId))) {
      set.status = 422
      return { success: false, error: { code: 'INVALID_AREA', message: 'Area not found in this tenant' } }
    }

    const updates: Record<string, unknown> = { updatedBy: user.sub }
    if (body.name        !== undefined) updates.name        = body.name
    if (body.description !== undefined) updates.description = body.description
    if (body.areaId      !== undefined) updates.areaId      = body.areaId
    if (body.isActive    !== undefined) updates.isActive    = body.isActive

    if (body.items !== undefined) {
      const existingItems = await db
        .select()
        .from(auditTemplateItems)
        .where(eq(auditTemplateItems.templateId, params.id))
      const existingById = new Map(existingItems.map(it => [Number(it.id), it]))
      for (const item of body.items) {
        if (item.id !== undefined && !existingById.has(Number(item.id))) {
          set.status = 422
          return { success: false, error: { code: 'INVALID_ITEM', message: `Template item ${item.id} is not part of this template` } }
        }
      }
      if (!(await areSPillarIds(body.items.map((item) => item.sPillarId)))) {
        set.status = 422
        return { success: false, error: { code: 'INVALID_PILLAR', message: '5S pillar not found' } }
      }
    }

    await withTransaction(async () => {
      await db.update(auditTemplates).set(updates).where(eq(auditTemplates.id, params.id))
      const { updatedBy: _by, ...changed } = updates
      await writeAudit({
        tenantId: existing.tenantId, entityType: ENTITY_TYPE.AUDIT_TEMPLATE, entityId: params.id,
        action: AUDIT_ACTION.UPDATE, actorId: user.sub,
        diff: {
          ...buildDiff(existing as any, changed),
          ...(body.items !== undefined ? { items: ['replaced', body.items.length] } : {}),
        },
      })

      if (body.items === undefined) return

      const existingItems = await db
        .select()
        .from(auditTemplateItems)
        .where(eq(auditTemplateItems.templateId, params.id))
      const providedIds = new Set<number>()

      for (let i = 0; i < body.items.length; i += 1) {
        const item = body.items[i]
        const incomingId = item.id !== undefined ? Number(item.id) : null

        if (incomingId !== null) {
          providedIds.add(incomingId)
          await db.update(auditTemplateItems)
            .set({
              sPillarId: item.sPillarId,
              question:  item.question,
              guidance:  item.guidance,
              maxScore:  item.maxScore ?? 5,
              sortOrder: i,
              isActive:  true,
            })
            .where(eq(auditTemplateItems.id, incomingId))
        } else {
          const insertId = await insertAndGetId(auditTemplateItems, {
            templateId: params.id,
            sPillarId:  item.sPillarId,
            question:   item.question,
            guidance:   item.guidance,
            maxScore:   item.maxScore ?? 5,
            sortOrder:  i,
            isActive:   true,
          })
          if (insertId) providedIds.add(insertId)
        }
      }

      for (const ex of existingItems) {
        const exId = Number(ex.id)
        if (!providedIds.has(exId) && ex.isActive) {
          await db.update(auditTemplateItems)
            .set({ isActive: false })
            .where(eq(auditTemplateItems.id, exId))
        }
      }
    })

    const [updated] = await db.select().from(auditTemplates).where(eq(auditTemplates.id, params.id)).limit(1)
    return { success: true, data: updated }
  }, {
    params: t.Object({ id: t.Numeric() }),
    body: t.Partial(t.Object({
      name:        t.String({ minLength: 3 }),
      description: t.Nullable(t.String()),
      areaId:      t.Nullable(t.Number()),
      isActive:    t.Boolean(),
      items:       t.Array(t.Object({
        id:        t.Optional(t.Number()),
        sPillarId: t.Number(),
        question:  t.String({ minLength: 5 }),
        guidance:  t.Optional(t.String()),
        // Positive whole number: scores are integers 0..maxScore.
        maxScore:  t.Optional(t.Integer({ minimum: 1, maximum: 100 })),
      })),
    })),
    detail: { tags: ['audit'], summary: 'Update audit template metadata and checklist items' },
  })

  // ─── DELETE /audit-checklists/templates/:id — soft archive ───────────────────
  .delete('/templates/:id', async ({ user, params, set }) => {
    requireRole(user, ROLE.MANAGER)
    const [existing] = await db
      .select()
      .from(auditTemplates)
      .where(and(eq(auditTemplates.id, params.id), eq(auditTemplates.tenantId, user.tenantId)))
      .limit(1)

    if (!existing) {
      set.status = 404
      return { success: false, error: { code: 'NOT_FOUND', message: 'Template not found' } }
    }

    requireTenant(user, existing.tenantId)

    if (existing.archivedAt) return { success: true, data: { message: 'Already archived' } }

    await withTransaction(async () => {
      await db.update(auditTemplates)
        .set({ archivedAt: new Date(), archivedBy: user.sub })
        .where(eq(auditTemplates.id, params.id))
      await writeAudit({
        tenantId: existing.tenantId, entityType: ENTITY_TYPE.AUDIT_TEMPLATE, entityId: params.id,
        action: AUDIT_ACTION.DELETE, actorId: user.sub,
      })
    })

    return { success: true, data: { message: 'Template archived' } }
  }, {
    params: t.Object({ id: t.Numeric() }),
    detail: { tags: ['audit'], summary: 'Archive audit template (soft delete)' },
  })
