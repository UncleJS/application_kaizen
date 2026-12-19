import { Elysia, t } from 'elysia'
import { db, insertAndGetId, withTransaction } from '../lib/db'
import { writeAudit, buildDiff } from '../lib/audit'
import { authGuard, requireTenant, requireRole } from '../middleware/auth'
import { auditTemplates, auditTemplateItems, auditRuns, auditRunItems, lkpStatus } from '@kaizen/db'
import { eq, and, desc, count, isNull, inArray, sql } from 'drizzle-orm'
import { likeContains } from '../lib/search'
import { buildOrderBy, statusOrder, userNames } from '../lib/sort'
import { AUDIT_ACTION, AUDIT_RUN_STATUS_TRANSITIONS, ENTITY_TYPE, ERROR_CODE, DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE, ROLE } from '@kaizen/shared'
import { isActiveTenantMember, isTenantArea, statusForEntity } from '../lib/tenant-validation'
import { invalidDate, readDateOnly } from '../lib/dates'
import {
  WriteConflict,
  emptyUpdate,
  guardedUpdate,
  hasUpdateFields,
  lockForWrite,
  missingExpectedUpdatedAt,
  nextUpdatedAt,
  optionalExpectedUpdatedAt,
  parseExpectedUpdatedAt,
  staleStatus,
  writeConflictResponse,
} from '../lib/concurrency'
import { transitionError } from '../lib/status'

/** True when the run has no items yet or any item has no score. */
async function hasUnscoredItems(runId: number): Promise<boolean> {
  const rows = await db
    .select({ score: auditRunItems.score })
    .from(auditRunItems)
    .where(eq(auditRunItems.runId, runId))
  return rows.length === 0 || rows.some((row) => row.score == null)
}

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

    // Server-side sort over the whole result set; id keeps paging stable.
    const sortCols = {
      template:  () => [sql`(SELECT ${auditTemplates.name} FROM ${auditTemplates} WHERE ${auditTemplates.id} = ${auditRuns.templateId})`],
      status:    () => [statusOrder(auditRuns.statusId)],
      score:     () => [sql`${auditRuns.totalScore} / NULLIF(${auditRuns.maxScore}, 0)`],
      auditor:   () => userNames(auditRuns.assignedTo),
      conducted: () => [auditRuns.conductedAt],
    } as const
    const orderBy = query.sort
      ? buildOrderBy([...sortCols[query.sort]()], query.order, auditRuns.id)
      : [desc(auditRuns.conductedAt)]

    const [rows, [{ total }]] = await Promise.all([
      db.select().from(auditRuns).where(where).orderBy(...orderBy).limit(pageSize).offset(offset),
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
      sort:       t.Optional(t.Union([
        t.Literal('template'), t.Literal('status'), t.Literal('score'), t.Literal('auditor'), t.Literal('conducted'),
      ])),
      order:      t.Optional(t.Union([t.Literal('asc'), t.Literal('desc')])),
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

    // Join each scored item to its template question whether or not the question
    // is still active: removing a question from a template must not blank out
    // the text on runs that already scored it.
    const runItems = await db
      .select({
        id:             auditRunItems.id,
        runId:          auditRunItems.runId,
        templateItemId: auditRunItems.templateItemId,
        score:          auditRunItems.score,
        note:           auditRunItems.note,
        photoUrl:       auditRunItems.photoUrl,
        createdAt:      auditRunItems.createdAt,
        updatedAt:      auditRunItems.updatedAt,
        question:       auditTemplateItems.question,
        guidance:       auditTemplateItems.guidance,
        maxScore:       auditTemplateItems.maxScore,
        sPillarId:      auditTemplateItems.sPillarId,
        sortOrder:      auditTemplateItems.sortOrder,
        itemIsActive:   auditTemplateItems.isActive,
      })
      .from(auditRunItems)
      .leftJoin(auditTemplateItems, eq(auditRunItems.templateItemId, auditTemplateItems.id))
      .where(eq(auditRunItems.runId, params.id))
      .orderBy(auditTemplateItems.sortOrder, auditRunItems.id)

    return { success: true, data: { ...row, items: runItems } }
  }, {
    params: t.Object({ id: t.Numeric() }),
    detail: { tags: ['audit'], summary: 'Get audit run with scored items (each with its checklist question, including questions since removed from the template)' },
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

    const initialStatus = await statusForEntity(body.statusId, 'audit_run')
    if (!initialStatus) {
      set.status = 422
      return { success: false, error: { code: 'INVALID_STATUS', message: 'Invalid audit run status' } }
    }
    if (initialStatus.code === 'complete') {
      set.status = 422
      return { success: false, error: { code: ERROR_CODE.MISSING_SCORES, message: 'A new audit run cannot start as complete; score it first' } }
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
    if (!hasUpdateFields(body)) return emptyUpdate(set)
    const expected = parseExpectedUpdatedAt(body.expectedUpdatedAt)
    if (!expected) return missingExpectedUpdatedAt(set)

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

    const fromStatus = await statusForEntity(existing.statusId, 'audit_run')
    let toStatus: { id: number; code: string } | null = null
    if (body.statusId !== undefined) {
      toStatus = await statusForEntity(body.statusId, 'audit_run')
      if (!toStatus || !fromStatus) {
        set.status = 422
        return { success: false, error: { code: 'INVALID_STATUS', message: 'Invalid audit run status' } }
      }
      const blocked = transitionError(AUDIT_RUN_STATUS_TRANSITIONS, fromStatus.code, toStatus.code)
      if (blocked) {
        set.status = 422
        return blocked
      }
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

    const completing = toStatus?.code === 'complete' && fromStatus?.code !== 'complete'

    try {
      const updated = await guardedUpdate<typeof auditRuns.$inferSelect>({
        table:    auditRuns,
        id:       params.id,
        tenantId: user.tenantId,
        expected,
        label:    'Audit run',
        updates:  (before) => {
          if (before.statusId !== existing.statusId) throw staleStatus()
          return updateData
        },
        audit: (before, values) => ({
          tenantId:   user.tenantId,
          entityType: ENTITY_TYPE.AUDIT_RUN,
          entityId:   params.id,
          action:     AUDIT_ACTION.UPDATE,
          actorId:    user.sub,
          diff:       buildDiff(before as any, values),
        }),
        // Runs inside the transaction, after the run row is locked.
        beforeWrite: async (before) => {
          if (fromStatus?.code === 'complete') {
            throw new WriteConflict(409, ERROR_CODE.RUN_COMPLETE, 'A completed audit run cannot be changed')
          }
          if (completing) {
            if (await hasUnscoredItems(params.id)) {
              throw new WriteConflict(422, ERROR_CODE.MISSING_SCORES, 'Every checklist item needs a score before the audit can be completed')
            }
            updateData.conductedAt = before.conductedAt ?? new Date()
          }
        },
      })
      return { success: true, data: updated }
    } catch (err) {
      return writeConflictResponse(err, set)
    }
  }, {
    params: t.Object({ id: t.Numeric() }),
    body: t.Object({
      statusId:    t.Optional(t.Number()),
      assignedTo:  t.Optional(t.Number()),
      scheduledAt: t.Optional(t.Nullable(t.String())),
      notes:       t.Optional(t.Nullable(t.String())),
      expectedUpdatedAt: t.Optional(t.String()),
    }),
    detail: { tags: ['audit'], summary: 'Update audit run metadata (requires expectedUpdatedAt; complete needs every item scored)' },
  })

  // ─── POST /audit-checklists/runs/:id/backfill-items ─────────────────────────
  // Concurrency: the run row is locked FOR UPDATE, the "already has items"
  // check runs under that lock, and the insert is INSERT IGNORE against the
  // unique (run_id, template_item_id) index, so parallel calls cannot add
  // duplicate rows.
  .post('/runs/:id/backfill-items', async ({ user, params, set }) => {
    requireRole(user, ROLE.CONTRIBUTOR)

    try {
      const result = await withTransaction(async () => {
        const run = await lockForWrite<typeof auditRuns.$inferSelect>(
          auditRuns,
          and(eq(auditRuns.id, params.id), eq(auditRuns.tenantId, user.tenantId)),
          null,
          'Audit run',
        )
        const status = await statusForEntity(run.statusId, 'audit_run')
        if (status?.code === 'complete') {
          throw new WriteConflict(409, ERROR_CODE.RUN_COMPLETE, 'A completed audit run cannot be changed')
        }

        const currentItems = await db
          .select({ id: auditRunItems.id })
          .from(auditRunItems)
          .where(eq(auditRunItems.runId, params.id))
          .limit(1)
        if (currentItems.length > 0) {
          return { inserted: 0, message: 'Run already has checklist items' }
        }

        const templateItems = await db
          .select()
          .from(auditTemplateItems)
          .where(and(
            eq(auditTemplateItems.templateId, run.templateId),
            eq(auditTemplateItems.isActive, true),
          ))
          .orderBy(auditTemplateItems.sortOrder)

        if (templateItems.length === 0) {
          throw new WriteConflict(422, 'NO_TEMPLATE_ITEMS', 'Template has no active checklist items to backfill')
        }

        const maxScore = templateItems.reduce((sum, i) => sum + (i.maxScore ?? 5), 0)

        await db.insert(auditRunItems).ignore().values(
          templateItems.map((ti) => ({
            runId:          params.id,
            templateItemId: ti.id,
          })),
        )

        await db.update(auditRuns)
          .set({
            maxScore,
            totalScore: null,
            updatedBy:  user.sub,
            updatedAt:  nextUpdatedAt(run.updatedAt),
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
        return { inserted: templateItems.length, maxScore }
      })
      return { success: true, data: result }
    } catch (err) {
      return writeConflictResponse(err, set)
    }
  }, {
    params: t.Object({ id: t.Numeric() }),
    detail: { tags: ['audit'], summary: 'Backfill checklist items into an existing audit run' },
  })

  // ─── PATCH /audit-checklists/runs/:id/score — submit scores ──────────────────
  // Everything that depends on the current scores (completed-run check,
  // markComplete check, total) runs inside one transaction with the run row
  // locked, so two scorers cannot interleave.
  .patch('/runs/:id/score', async ({ user, params, body, set }) => {
    requireRole(user, ROLE.CONTRIBUTOR)
    const expected = optionalExpectedUpdatedAt(body.expectedUpdatedAt)
    if (expected === null) return missingExpectedUpdatedAt(set)

    const photoOk = new RegExp(
      `^/uploads/${user.tenantId}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\\.(jpg|png|webp)$`,
      'i',
    )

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

    try {
      const updated = await withTransaction(async () => {
        const run = await lockForWrite<typeof auditRuns.$inferSelect>(
          auditRuns,
          and(eq(auditRuns.id, params.id), eq(auditRuns.tenantId, user.tenantId)),
          expected ?? null,
          'Audit run',
        )
        const status = await statusForEntity(run.statusId, 'audit_run')
        if (status?.code === 'complete') {
          throw new WriteConflict(409, ERROR_CODE.RUN_COMPLETE, 'A completed audit run cannot be re-scored')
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

        for (const scored of body.scores) {
          const row = byItem.get(scored.templateItemId)
          if (!row) {
            throw new WriteConflict(422, 'INVALID_ITEM', 'Score is not for an item on this audit')
          }
          if (scored.score !== null && (!Number.isInteger(scored.score) || scored.score < 0 || scored.score > row.maxScore)) {
            throw new WriteConflict(422, 'INVALID_SCORE', `Score must be an integer from 0 to ${row.maxScore}`)
          }
          if (scored.photoUrl === '' || (scored.photoUrl != null && !photoOk.test(scored.photoUrl))) {
            throw new WriteConflict(422, 'INVALID_PHOTO', 'Photo must be an upload from this tenant')
          }
          row.score = scored.score
        }

        if (body.markComplete && (runItems.length === 0 || [...byItem.values()].some(row => row.score == null))) {
          throw new WriteConflict(422, ERROR_CODE.MISSING_SCORES, 'Every checklist item needs a score before the audit can be completed')
        }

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

        const totalScore = [...byItem.values()].reduce((sum, i) => sum + (i.score ?? 0), 0)

        await db.update(auditRuns)
          .set({
            totalScore,
            conductedAt: body.markComplete ? new Date() : run.conductedAt,
            ...(completeStatusId !== undefined ? { statusId: completeStatusId } : {}),
            updatedBy:   user.sub,
            updatedAt:   nextUpdatedAt(run.updatedAt),
          })
          .where(eq(auditRuns.id, params.id))

        await writeAudit({
          tenantId:   user.tenantId,
          entityType: ENTITY_TYPE.AUDIT_RUN,
          entityId:   params.id,
          action:     body.markComplete ? AUDIT_ACTION.STATUS_CHANGE : AUDIT_ACTION.UPDATE,
          actorId:    user.sub,
          diff:       body.markComplete
            ? { totalScore, status: [status?.code ?? null, 'complete'] }
            : { totalScore },
        })

        const [after] = await db.select().from(auditRuns).where(eq(auditRuns.id, params.id)).limit(1)
        return after
      })
      return { success: true, data: updated }
    } catch (err) {
      return writeConflictResponse(err, set)
    }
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
      expectedUpdatedAt: t.Optional(t.String()),
    }),
    detail: { tags: ['audit'], summary: 'Submit scores for audit run items (a completed run cannot be re-scored)' },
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
