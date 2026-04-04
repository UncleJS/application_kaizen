import { Elysia, t } from 'elysia'
import { db } from '../lib/db'
import { writeAudit, buildDiff } from '../lib/audit'
import { authGuard, requireTenant, requireRole } from '../middleware/auth'
import { auditTemplates, auditTemplateItems, auditRuns, auditRunItems } from '@kaizen/db'
import { eq, and, desc, count, isNull, sql } from 'drizzle-orm'
import { AUDIT_ACTION, ENTITY_TYPE, DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE, ROLE } from '@kaizen/shared'
import { isActiveTenantMember, isTenantArea } from '../lib/tenant-validation'

export const auditChecklistRoutes = new Elysia({ prefix: '/audit-checklists' })
  .use(authGuard)

  // ═══════════════════════════════ TEMPLATES ═══════════════════════════════════

  // ─── GET /audit-checklists/templates ─────────────────────────────────────────
  .get('/templates', async ({ user, query }) => {
    const conditions = [
      eq(auditTemplates.tenantId, user.tenantId),
      isNull(auditTemplates.archivedAt),
    ]
    if (query.areaId) conditions.push(eq(auditTemplates.areaId, query.areaId))

    const rows = await db
      .select()
      .from(auditTemplates)
      .where(and(...conditions))
      .orderBy(auditTemplates.name)

    return { success: true, data: rows }
  }, {
    query: t.Object({
      areaId: t.Optional(t.Numeric()),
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

    const [_tmplRes] = await db.insert(auditTemplates).values({
      tenantId:    user.tenantId,
      name:        body.name,
      description: body.description,
      areaId:      body.areaId,
      createdBy:   user.sub,
    }).execute() as any

    const id = (_tmplRes as any).insertId

    // Insert checklist items if provided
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
        maxScore:  t.Optional(t.Number()),
      }))),
    }),
    detail: { tags: ['audit'], summary: 'Create 5S audit template with optional checklist items' },
  })

  // ─── PATCH /audit-checklists/templates/:id — update template + checklist ────
  .patch('/templates/:id', async ({ user, params, body, set }) => {
    requireRole(user, ROLE.CONTRIBUTOR)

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

    await db.update(auditTemplates).set(updates).where(eq(auditTemplates.id, params.id))

    if (body.items !== undefined) {
      const existingItems = await db
        .select()
        .from(auditTemplateItems)
        .where(eq(auditTemplateItems.templateId, params.id))

      const existingById = new Map<number, typeof existingItems[number]>()
      for (const it of existingItems) existingById.set(Number(it.id), it)

      const providedIds = new Set<number>()

      for (let i = 0; i < body.items.length; i += 1) {
        const item = body.items[i]
        const incomingId = item.id !== undefined ? Number(item.id) : null

        if (incomingId !== null) {
          const found = existingById.get(incomingId)
          if (!found) {
            set.status = 422
            return { success: false, error: { code: 'INVALID_ITEM', message: `Template item ${incomingId} is not part of this template` } }
          }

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
          const [insRes] = await db.insert(auditTemplateItems)
            .values({
              templateId: params.id,
              sPillarId:  item.sPillarId,
              question:   item.question,
              guidance:   item.guidance,
              maxScore:   item.maxScore ?? 5,
              sortOrder:  i,
              isActive:   true,
            })
            .execute() as any

          const insertId = Number((insRes as any).insertId)
          if (insertId) providedIds.add(insertId)
        }
      }

      // Archive-compat behavior: deactivate removed items (never hard-delete)
      for (const ex of existingItems) {
        const exId = Number(ex.id)
        if (!providedIds.has(exId) && ex.isActive) {
          await db.update(auditTemplateItems)
            .set({ isActive: false })
            .where(eq(auditTemplateItems.id, exId))
        }
      }
    }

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
        maxScore:  t.Optional(t.Number()),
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

    await db.update(auditTemplates)
      .set({ archivedAt: new Date(), archivedBy: user.sub })
      .where(eq(auditTemplates.id, params.id))

    return { success: true, data: { message: 'Template archived' } }
  }, {
    params: t.Object({ id: t.Numeric() }),
    detail: { tags: ['audit'], summary: 'Archive audit template (soft delete)' },
  })

  // ═══════════════════════════════ RUNS ════════════════════════════════════════

  // ─── GET /audit-checklists/runs ──────────────────────────────────────────────
  .get('/runs', async ({ user, query }) => {
    const page     = Math.max(1, query.page     ?? 1)
    const pageSize = Math.min(MAX_PAGE_SIZE, Math.max(1, query.pageSize ?? DEFAULT_PAGE_SIZE))
    const offset   = (page - 1) * pageSize

    const conditions = [
      eq(auditRuns.tenantId, user.tenantId),
      isNull(auditRuns.archivedAt),
    ]
    if (query.templateId) conditions.push(eq(auditRuns.templateId, query.templateId))
    if (query.areaId)     conditions.push(eq(auditRuns.areaId,     query.areaId))

    const where = and(...conditions)

    const [rows, [{ total }]] = await Promise.all([
      db.select().from(auditRuns).where(where).orderBy(desc(auditRuns.conductedAt)).limit(pageSize).offset(offset),
      db.select({ total: count() }).from(auditRuns).where(where),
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
      templateId: t.Optional(t.Numeric()),
      areaId:     t.Optional(t.Numeric()),
    }),
    detail: { tags: ['audit'], summary: 'List 5S audit runs' },
  })

  // ─── GET /audit-checklists/runs/:id ──────────────────────────────────────────
  .get('/runs/:id', async ({ user, params, set }) => {
    const [row] = await db
      .select()
      .from(auditRuns)
      .where(and(eq(auditRuns.id, params.id), eq(auditRuns.tenantId, user.tenantId)))
      .limit(1)

    if (!row) {
      set.status = 404
      return { success: false, error: { code: 'NOT_FOUND', message: 'Audit run not found' } }
    }

    requireTenant(user, row.tenantId)

    const runItems = await db
      .select()
      .from(auditRunItems)
      .where(eq(auditRunItems.runId, params.id))

    return { success: true, data: { ...row, items: runItems } }
  }, {
    params: t.Object({ id: t.Numeric() }),
    detail: { tags: ['audit'], summary: 'Get audit run with scored items' },
  })

  // ─── POST /audit-checklists/runs ─────────────────────────────────────────────
  .post('/runs', async ({ user, body, set }) => {
    requireRole(user, ROLE.CONTRIBUTOR)

    if (!(await isActiveTenantMember(user.tenantId, body.assignedTo))) {
      set.status = 422
      return { success: false, error: { code: 'INVALID_ASSIGNEE', message: 'Assigned user is not an active member of this tenant' } }
    }

    if (body.areaId !== undefined && !(await isTenantArea(user.tenantId, body.areaId))) {
      set.status = 422
      return { success: false, error: { code: 'INVALID_AREA', message: 'Area not found in this tenant' } }
    }

    const [template] = await db
      .select({ id: auditTemplates.id, tenantId: auditTemplates.tenantId })
      .from(auditTemplates)
      .where(and(
        eq(auditTemplates.id, body.templateId),
        eq(auditTemplates.tenantId, user.tenantId),
        isNull(auditTemplates.archivedAt),
      ))
      .limit(1)

    if (!template) {
      set.status = 422
      return { success: false, error: { code: 'INVALID_TEMPLATE', message: 'Template not found in this tenant' } }
    }

    requireTenant(user, template.tenantId)

    // Compute maxScore from template items
    const templateItems = await db
      .select()
      .from(auditTemplateItems)
      .where(and(
        eq(auditTemplateItems.templateId, template.id),
        eq(auditTemplateItems.isActive, true),
      ))

    const maxScore = templateItems.reduce((sum, i) => sum + (i.maxScore ?? 5), 0)

    const [_runRes] = await db.insert(auditRuns).values({
      tenantId:    user.tenantId,
      templateId:  body.templateId,
      areaId:      body.areaId,
      statusId:    body.statusId,
      assignedTo:  body.assignedTo,
      createdBy:   user.sub,
      scheduledAt: body.scheduledAt ? new Date(body.scheduledAt) : undefined,
      maxScore,
      notes:       body.notes,
    }).execute() as any

    const id = (_runRes as any).insertId

    // Pre-populate run items from template
    if (templateItems.length > 0) {
      await db.insert(auditRunItems).values(
        templateItems.map((ti) => ({
          runId:          id,
          templateItemId: ti.id,
        }))
      )
    }

    await writeAudit({
      tenantId:   user.tenantId,
      entityType: ENTITY_TYPE.AUDIT_RUN,
      entityId:   id,
      action:     AUDIT_ACTION.INSERT,
      actorId:    user.sub,
    })

    const [created] = await db.select().from(auditRuns).where(eq(auditRuns.id, id)).limit(1)
    set.status = 201
    return { success: true, data: created }
  }, {
    body: t.Object({
      templateId:  t.Number(),
      statusId:    t.Number(),
      assignedTo:  t.Number(),
      areaId:      t.Optional(t.Number()),
      scheduledAt: t.Optional(t.String()),
      notes:       t.Optional(t.String()),
    }),
    detail: { tags: ['audit'], summary: 'Create a new 5S audit run (pre-populates items from template)' },
  })

  // ─── PATCH /audit-checklists/runs/:id — update run metadata ─────────────────
  .patch('/runs/:id', async ({ user, params, body, set }) => {
    requireRole(user, ROLE.CONTRIBUTOR)
    const [existing] = await db
      .select()
      .from(auditRuns)
      .where(and(eq(auditRuns.id, params.id), eq(auditRuns.tenantId, user.tenantId)))
      .limit(1)

    if (!existing) {
      set.status = 404
      return { success: false, error: { code: 'NOT_FOUND', message: 'Audit run not found' } }
    }

    requireTenant(user, existing.tenantId)

    if (body.assignedTo !== undefined && !(await isActiveTenantMember(user.tenantId, body.assignedTo))) {
      set.status = 422
      return { success: false, error: { code: 'INVALID_ASSIGNEE', message: 'Assigned user is not an active member of this tenant' } }
    }

    const updateData: Record<string, unknown> = { updatedBy: user.sub }
    if (body.statusId    !== undefined) updateData.statusId    = body.statusId
    if (body.assignedTo  !== undefined) updateData.assignedTo  = body.assignedTo
    if (body.scheduledAt !== undefined) updateData.scheduledAt = body.scheduledAt ? new Date(body.scheduledAt) : null
    if (body.notes       !== undefined) updateData.notes       = body.notes

    await db.update(auditRuns).set(updateData).where(eq(auditRuns.id, params.id))

    await writeAudit({
      tenantId:   user.tenantId,
      entityType: ENTITY_TYPE.AUDIT_RUN,
      entityId:   params.id,
      action:     AUDIT_ACTION.UPDATE,
      actorId:    user.sub,
      diff:       buildDiff(existing, updateData),
    })

    const [updated] = await db.select().from(auditRuns).where(eq(auditRuns.id, params.id)).limit(1)
    return { success: true, data: updated }
  }, {
    params: t.Object({ id: t.Numeric() }),
    body: t.Object({
      statusId:    t.Optional(t.Number()),
      assignedTo:  t.Optional(t.Number()),
      scheduledAt: t.Optional(t.Nullable(t.String())),
      notes:       t.Optional(t.Nullable(t.String())),
    }),
    detail: { tags: ['audit'], summary: 'Update audit run metadata (status, assignee, schedule, notes)' },
  })

  // ─── POST /audit-checklists/runs/:id/backfill-items ─────────────────────────
  .post('/runs/:id/backfill-items', async ({ user, params, set }) => {
    requireRole(user, ROLE.CONTRIBUTOR)

    const [existing] = await db
      .select()
      .from(auditRuns)
      .where(and(eq(auditRuns.id, params.id), eq(auditRuns.tenantId, user.tenantId)))
      .limit(1)

    if (!existing) {
      set.status = 404
      return { success: false, error: { code: 'NOT_FOUND', message: 'Audit run not found' } }
    }

    requireTenant(user, existing.tenantId)

    if (existing.archivedAt) {
      set.status = 409
      return { success: false, error: { code: 'ARCHIVED', message: 'Cannot backfill an archived run' } }
    }

    const currentItems = await db
      .select({ id: auditRunItems.id })
      .from(auditRunItems)
      .where(eq(auditRunItems.runId, params.id))

    if (currentItems.length > 0) {
      return {
        success: true,
        data: {
          inserted: 0,
          message: 'Run already has checklist items',
        },
      }
    }

    const templateItems = await db
      .select()
      .from(auditTemplateItems)
      .where(and(
        eq(auditTemplateItems.templateId, existing.templateId),
        eq(auditTemplateItems.isActive, true),
      ))
      .orderBy(auditTemplateItems.sortOrder)

    if (templateItems.length === 0) {
      set.status = 422
      return { success: false, error: { code: 'NO_TEMPLATE_ITEMS', message: 'Template has no active checklist items to backfill' } }
    }

    await db.insert(auditRunItems).values(
      templateItems.map((ti) => ({
        runId:          params.id,
        templateItemId: ti.id,
      })),
    )

    const maxScore = templateItems.reduce((sum, i) => sum + (i.maxScore ?? 5), 0)

    await db.update(auditRuns)
      .set({
        maxScore,
        totalScore: null,
        updatedBy: user.sub,
      })
      .where(eq(auditRuns.id, params.id))

    await writeAudit({
      tenantId:   user.tenantId,
      entityType: ENTITY_TYPE.AUDIT_RUN,
      entityId:   params.id,
      action:     AUDIT_ACTION.UPDATE,
      actorId:    user.sub,
      diff:       { backfilledItems: templateItems.length, maxScore },
    })

    return {
      success: true,
      data: {
        inserted: templateItems.length,
        maxScore,
      },
    }
  }, {
    params: t.Object({ id: t.Numeric() }),
    detail: { tags: ['audit'], summary: 'Backfill checklist items into an existing audit run' },
  })

  // ─── PATCH /audit-checklists/runs/:id/score — submit scores ──────────────────
  .patch('/runs/:id/score', async ({ user, params, body, set }) => {
    requireRole(user, ROLE.CONTRIBUTOR)
    const [existing] = await db
      .select()
      .from(auditRuns)
      .where(and(eq(auditRuns.id, params.id), eq(auditRuns.tenantId, user.tenantId)))
      .limit(1)

    if (!existing) {
      set.status = 404
      return { success: false, error: { code: 'NOT_FOUND', message: 'Audit run not found' } }
    }

    requireTenant(user, existing.tenantId)

    // Update each scored item
    for (const scored of body.scores) {
      await db.update(auditRunItems)
        .set({ score: scored.score, note: scored.note, photoUrl: scored.photoUrl })
        .where(and(
          eq(auditRunItems.runId, params.id),
          eq(auditRunItems.templateItemId, scored.templateItemId),
        ))
    }

    // Compute new total score
    const runItems = await db
      .select()
      .from(auditRunItems)
      .where(eq(auditRunItems.runId, params.id))

    const totalScore = runItems.reduce((sum, i) => sum + (i.score ?? 0), 0)

    await db.update(auditRuns)
      .set({
        totalScore,
        conductedAt: body.markComplete ? new Date() : existing.conductedAt,
        updatedBy:   user.sub,
      })
      .where(eq(auditRuns.id, params.id))

    await writeAudit({
      tenantId:   user.tenantId,
      entityType: ENTITY_TYPE.AUDIT_RUN,
      entityId:   params.id,
      action:     AUDIT_ACTION.UPDATE,
      actorId:    user.sub,
      diff:       { totalScore },
    })

    const [updated] = await db.select().from(auditRuns).where(eq(auditRuns.id, params.id)).limit(1)
    return { success: true, data: updated }
  }, {
    params: t.Object({ id: t.Numeric() }),
    body: t.Object({
      scores: t.Array(t.Object({
        templateItemId: t.Number(),
        score:          t.Number(),
        note:           t.Optional(t.String()),
        photoUrl:       t.Optional(t.String()),
      }), { minItems: 1 }),
      markComplete: t.Optional(t.Boolean()),
    }),
    detail: { tags: ['audit'], summary: 'Submit scores for audit run items' },
  })

  // ─── DELETE /audit-checklists/runs/:id — soft archive ────────────────────────
  .delete('/runs/:id', async ({ user, params, set }) => {
    requireRole(user, ROLE.MANAGER)
    const [existing] = await db
      .select()
      .from(auditRuns)
      .where(and(eq(auditRuns.id, params.id), eq(auditRuns.tenantId, user.tenantId)))
      .limit(1)

    if (!existing) {
      set.status = 404
      return { success: false, error: { code: 'NOT_FOUND', message: 'Audit run not found' } }
    }

    requireTenant(user, existing.tenantId)

    if (existing.archivedAt) return { success: true, data: { message: 'Already archived' } }

    await db.update(auditRuns)
      .set({ archivedAt: new Date(), archivedBy: user.sub })
      .where(eq(auditRuns.id, params.id))

    await writeAudit({
      tenantId:   user.tenantId,
      entityType: ENTITY_TYPE.AUDIT_RUN,
      entityId:   params.id,
      action:     AUDIT_ACTION.DELETE,
      actorId:    user.sub,
    })

    return { success: true, data: { message: 'Audit run archived' } }
  }, {
    params: t.Object({ id: t.Numeric() }),
    detail: { tags: ['audit'], summary: 'Archive audit run (soft delete)' },
  })
