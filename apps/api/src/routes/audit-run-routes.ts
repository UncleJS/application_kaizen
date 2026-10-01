import { Elysia, t } from 'elysia'
import { db, insertAndGetId, withTransaction } from '../lib/db'
import { writeAudit, buildDiff } from '../lib/audit'
import { authGuard, requireTenant, requireRole } from '../middleware/auth'
import { auditTemplates, auditTemplateItems, auditRuns, auditRunItems, lkpStatus } from '@kaizen/db'
import { eq, and, desc, count, isNull, inArray } from 'drizzle-orm'
import { likeContains } from '../lib/search'
import { AUDIT_ACTION, ENTITY_TYPE, DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE, ROLE } from '@kaizen/shared'
import { isActiveTenantMember, isTenantArea, statusForEntity } from '../lib/tenant-validation'
import { invalidDate, readDateOnly } from '../lib/dates'

// 5S audit *run* routes — mounted under `/audit-checklists`. Companion file to
// audit-template-routes.ts; together they replace the original
// audit-checklists.ts (split for readability per Phase 7 finding M-1).
export const auditRunRoutes = new Elysia({ prefix: '/audit-checklists' })
  .use(authGuard)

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
    if (query.search?.trim()) {
      conditions.push(inArray(
        auditRuns.templateId,
        db.select({ id: auditTemplates.id }).from(auditTemplates).where(and(
          eq(auditTemplates.tenantId, user.tenantId),
          likeContains(auditTemplates.name, query.search.trim()),
        )),
      ))
    }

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
      search:     t.Optional(t.String()),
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

    if (!(await statusForEntity(body.statusId, 'audit_run'))) {
      set.status = 422
      return { success: false, error: { code: 'INVALID_STATUS', message: 'Invalid audit run status' } }
    }

    let scheduledAt: Date | undefined
    if (body.scheduledAt) {
      const parsed = readDateOnly(body.scheduledAt)
      if (parsed === false) {
        set.status = 422
        return invalidDate('scheduledAt')
      }
      scheduledAt = parsed ?? undefined
    }

    const id = await withTransaction(async () => {
      const id = await insertAndGetId(auditRuns, {
        tenantId:    user.tenantId,
        templateId:  body.templateId,
        areaId:      body.areaId,
        statusId:    body.statusId,
        assignedTo:  body.assignedTo,
        createdBy:   user.sub,
        scheduledAt,
        maxScore,
        notes:       body.notes,
      })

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
      return id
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

    if (existing.archivedAt) {
      set.status = 409
      return { success: false, error: { code: 'ARCHIVED', message: 'Cannot update an archived audit run' } }
    }

    if (body.assignedTo !== undefined && !(await isActiveTenantMember(user.tenantId, body.assignedTo))) {
      set.status = 422
      return { success: false, error: { code: 'INVALID_ASSIGNEE', message: 'Assigned user is not an active member of this tenant' } }
    }

    if (body.statusId !== undefined && !(await statusForEntity(body.statusId, 'audit_run'))) {
      set.status = 422
      return { success: false, error: { code: 'INVALID_STATUS', message: 'Invalid audit run status' } }
    }

    const updateData: Record<string, unknown> = { updatedBy: user.sub }
    if (body.statusId    !== undefined) updateData.statusId    = body.statusId
    if (body.assignedTo  !== undefined) updateData.assignedTo  = body.assignedTo
    if (body.scheduledAt !== undefined) {
      const parsed = readDateOnly(body.scheduledAt)
      if (parsed === false) {
        set.status = 422
        return invalidDate('scheduledAt')
      }
      updateData.scheduledAt = parsed
    }
    if (body.notes       !== undefined) updateData.notes       = body.notes

    await withTransaction(async () => {
      await db.update(auditRuns).set(updateData).where(eq(auditRuns.id, params.id))

      await writeAudit({
        tenantId:   user.tenantId,
        entityType: ENTITY_TYPE.AUDIT_RUN,
        entityId:   params.id,
        action:     AUDIT_ACTION.UPDATE,
        actorId:    user.sub,
        diff:       buildDiff(existing, updateData),
      })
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

    const maxScore = templateItems.reduce((sum, i) => sum + (i.maxScore ?? 5), 0)

    await withTransaction(async () => {
      await db.insert(auditRunItems).values(
        templateItems.map((ti) => ({
          runId:          params.id,
          templateItemId: ti.id,
        })),
      )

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

    if (existing.archivedAt) {
      set.status = 409
      return { success: false, error: { code: 'ARCHIVED', message: 'Cannot update an archived audit run' } }
    }

    const runItems = await db
      .select({
        templateItemId: auditRunItems.templateItemId,
        score:          auditRunItems.score,
        maxScore:       auditTemplateItems.maxScore,
      })
      .from(auditRunItems)
      .innerJoin(auditTemplateItems, eq(auditRunItems.templateItemId, auditTemplateItems.id))
      .where(eq(auditRunItems.runId, params.id))

    const byItem = new Map(runItems.map(row => [row.templateItemId, { ...row }]))
    const photoOk = new RegExp(
      `^/uploads/${user.tenantId}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\\.(jpg|png|webp)$`,
      'i',
    )

    for (const scored of body.scores) {
      const row = byItem.get(scored.templateItemId)
      if (!row) {
        set.status = 422
        return { success: false, error: { code: 'INVALID_ITEM', message: 'Score is not for an item on this audit' } }
      }
      if (scored.score !== null && (!Number.isInteger(scored.score) || scored.score < 0 || scored.score > row.maxScore)) {
        set.status = 422
        return { success: false, error: { code: 'INVALID_SCORE', message: `Score must be an integer from 0 to ${row.maxScore}` } }
      }
      if (scored.photoUrl != null && scored.photoUrl !== '' && !photoOk.test(scored.photoUrl)) {
        set.status = 422
        return { success: false, error: { code: 'INVALID_PHOTO', message: 'Photo must be an upload from this tenant' } }
      }
      if (scored.photoUrl === '') {
        set.status = 422
        return { success: false, error: { code: 'INVALID_PHOTO', message: 'Photo must be an upload from this tenant' } }
      }
      row.score = scored.score
    }

    if (body.markComplete && runItems.some(row => byItem.get(row.templateItemId)?.score == null)) {
      set.status = 422
      return { success: false, error: { code: 'INCOMPLETE_SCORES', message: 'Every checklist item needs a score before the audit can be completed' } }
    }

    let completeStatusId: number | undefined
    if (body.markComplete) {
      const [completeStatus] = await db
        .select({ id: lkpStatus.id })
        .from(lkpStatus)
        .where(and(
          eq(lkpStatus.entityType, 'audit_run'),
          eq(lkpStatus.code, 'complete'),
          eq(lkpStatus.isActive, true),
        ))
        .limit(1)
      if (!completeStatus) {
        set.status = 422
        return { success: false, error: { code: 'INVALID_STATUS', message: 'Complete audit status is not configured' } }
      }
      completeStatusId = completeStatus.id
    }

    await withTransaction(async () => {
      // Update each scored item
      for (const scored of body.scores) {
        await db.update(auditRunItems)
          .set({
            score: scored.score,
            note: scored.note,
            ...(scored.photoUrl !== undefined ? { photoUrl: scored.photoUrl } : {}),
          })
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
          ...(completeStatusId !== undefined ? { statusId: completeStatusId } : {}),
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
    })

    const [updated] = await db.select().from(auditRuns).where(eq(auditRuns.id, params.id)).limit(1)
    return { success: true, data: updated }
  }, {
    params: t.Object({ id: t.Numeric() }),
    body: t.Object({
      scores: t.Array(t.Object({
        templateItemId: t.Number(),
        score:          t.Union([t.Number(), t.Null()]),
        note:           t.Optional(t.String()),
        photoUrl:       t.Optional(t.Union([t.String(), t.Null()])),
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

    await withTransaction(async () => {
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
    })

    return { success: true, data: { message: 'Audit run archived' } }
  }, {
    params: t.Object({ id: t.Numeric() }),
    detail: { tags: ['audit'], summary: 'Archive audit run (soft delete)' },
  })
