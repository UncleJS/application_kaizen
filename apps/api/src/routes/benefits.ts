import { Elysia, t } from 'elysia'
import { db, insertAndGetId, withTransaction } from '../lib/db'
import { writeAudit, buildDiff } from '../lib/audit'
import { authGuard, requireTenant, requireRole } from '../middleware/auth'
import { benefits } from '@kaizen/db'
import { eq, and, desc, count, isNull } from 'drizzle-orm'
import { likeContains } from '../lib/search'
import { AUDIT_ACTION, ENTITY_TYPE, DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE, ROLE } from '@kaizen/shared'
import { isActiveTenantMember, isBenefitTypeId, isTenantItem } from '../lib/tenant-validation'
import { invalidDate, readDateOnly } from '../lib/dates'
import {
  emptyUpdate,
  guardedUpdate,
  hasUpdateFields,
  missingExpectedUpdatedAt,
  parseExpectedUpdatedAt,
  writeConflictResponse,
} from '../lib/concurrency'
import { applySignOff } from '../lib/signoff'

export const benefitRoutes = new Elysia({ prefix: '/benefits' })
  .use(authGuard)

  // ─── GET /benefits ────────────────────────────────────────────────────────────
  .get('/', async ({ user, query }) => {
    const page     = Math.max(1, query.page     ?? 1)
    const pageSize = Math.min(MAX_PAGE_SIZE, Math.max(1, query.pageSize ?? DEFAULT_PAGE_SIZE))
    const offset   = (page - 1) * pageSize

    const conditions = [
      eq(benefits.tenantId, user.tenantId),
      isNull(benefits.archivedAt),
    ]
    if (query.itemId) conditions.push(eq(benefits.itemId, query.itemId))
    if (query.search?.trim()) conditions.push(likeContains(benefits.description, query.search.trim()))

    const where = and(...conditions)

    const [rows, [{ total }]] = await Promise.all([
      db.select().from(benefits).where(where).orderBy(desc(benefits.createdAt)).limit(pageSize).offset(offset),
      db.select({ total: count() }).from(benefits).where(where),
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
    detail: { tags: ['benefits'], summary: 'List benefits with filters' },
  })

  // ─── GET /benefits/:id ───────────────────────────────────────────────────────
  .get('/:id', async ({ user, params, set }) => {
    const [row] = await db
      .select()
      .from(benefits)
      .where(and(eq(benefits.id, params.id), eq(benefits.tenantId, user.tenantId)))
      .limit(1)

    if (!row) {
      set.status = 404
      return { success: false, error: { code: 'NOT_FOUND', message: 'Benefit not found' } }
    }

    requireTenant(user, row.tenantId)

    return { success: true, data: row }
  }, {
    params: t.Object({ id: t.Numeric() }),
    detail: { tags: ['benefits'], summary: 'Get benefit by ID' },
  })

  // ─── POST /benefits ──────────────────────────────────────────────────────────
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

    if (!(await isBenefitTypeId(body.benefitTypeId, user.tenantId))) {
      set.status = 422
      return { success: false, error: { code: 'INVALID_BENEFIT_TYPE', message: 'Benefit type not available in this tenant' } }
    }

    let measurementDate: Date | undefined
    if (body.measurementDate) {
      const parsed = readDateOnly(body.measurementDate)
      if (parsed === false) {
        set.status = 422
        return invalidDate('measurementDate')
      }
      measurementDate = parsed ?? undefined
    }

    const id = await withTransaction(async () => {
      const id = await insertAndGetId(benefits, {
        tenantId:        user.tenantId,
        itemId:          body.itemId,
        benefitTypeId:   body.benefitTypeId,
        description:     body.description,
        unit:            body.unit,
        baselineValue:   body.baselineValue,
        targetValue:     body.targetValue,
        actualValue:     body.actualValue,
        measurementDate,
        assignedTo:      body.assignedTo,
        createdBy:       user.sub,
      })

      await writeAudit({
        tenantId:   user.tenantId,
        entityType: ENTITY_TYPE.BENEFIT,
        entityId:   id,
        action:     AUDIT_ACTION.INSERT,
        actorId:    user.sub,
      })
      return id
    })

    const [created] = await db.select().from(benefits).where(eq(benefits.id, id)).limit(1)
    set.status = 201
    return { success: true, data: created }
  }, {
    body: t.Object({
      itemId:          t.Number(),
      benefitTypeId:   t.Number(),
      assignedTo:      t.Number(),
      description:     t.Optional(t.String()),
      unit:            t.Optional(t.String()),
      baselineValue:   t.Optional(t.String()),
      targetValue:     t.Optional(t.String()),
      actualValue:     t.Optional(t.String()),
      measurementDate: t.Optional(t.String()),
    }),
    detail: { tags: ['benefits'], summary: 'Create a benefit measurement record' },
  })

  // ─── PATCH /benefits/:id ─────────────────────────────────────────────────────
  .patch('/:id', async ({ user, params, body, set }) => {
    requireRole(user, ROLE.CONTRIBUTOR)
    if (!hasUpdateFields(body)) return emptyUpdate(set)
    const expected = parseExpectedUpdatedAt(body.expectedUpdatedAt)
    if (!expected) return missingExpectedUpdatedAt(set)
    const [existing] = await db
      .select()
      .from(benefits)
      .where(and(eq(benefits.id, params.id), eq(benefits.tenantId, user.tenantId)))
      .limit(1)

    if (!existing) {
      set.status = 404
      return { success: false, error: { code: 'NOT_FOUND', message: 'Benefit not found' } }
    }

    if (existing.archivedAt) {
      set.status = 409
      return { success: false, error: { code: 'ARCHIVED', message: 'Cannot update an archived benefit' } }
    }

    requireTenant(user, existing.tenantId)

    if (body.assignedTo !== undefined && !(await isActiveTenantMember(user.tenantId, body.assignedTo))) {
      set.status = 422
      return { success: false, error: { code: 'INVALID_ASSIGNEE', message: 'Assigned user is not an active member of this tenant' } }
    }

    const updates: Record<string, unknown> = { updatedBy: user.sub }
    if (body.description     !== undefined) updates.description     = body.description
    if (body.unit            !== undefined) updates.unit            = body.unit
    if (body.baselineValue   !== undefined) updates.baselineValue   = body.baselineValue
    if (body.targetValue     !== undefined) updates.targetValue     = body.targetValue
    if (body.actualValue     !== undefined) updates.actualValue     = body.actualValue
    if (body.assignedTo      !== undefined) updates.assignedTo      = body.assignedTo
    if (body.measurementDate !== undefined) {
      const parsed = readDateOnly(body.measurementDate)
      if (parsed === false) {
        set.status = 422
        return invalidDate('measurementDate')
      }
      updates.measurementDate = parsed
    }

    try {
      const updated = await guardedUpdate<typeof benefits.$inferSelect>({
        table:    benefits,
        id:       params.id,
        tenantId: user.tenantId,
        expected,
        label:    'Benefit',
        updates,
        audit: (before, values) => ({
          tenantId:   user.tenantId,
          entityType: ENTITY_TYPE.BENEFIT,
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
      description:     t.String(),
      unit:            t.String(),
      baselineValue:   t.String(),
      targetValue:     t.String(),
      actualValue:     t.String(),
      assignedTo:      t.Number(),
      measurementDate: t.Union([t.String(), t.Null()]),
      expectedUpdatedAt: t.String(),
    })),
    detail: { tags: ['benefits'], summary: 'Update benefit fields (requires expectedUpdatedAt). Use POST /benefits/:id/verify to verify.' },
  })

  // ─── POST /benefits/:id/verify — MANAGER+ sign-off ───────────────────────────
  .post('/:id/verify', ({ user, params, body, set }) =>
    applySignOff(user, params.id, body, set, {
      table: benefits, label: 'Benefit', entityType: ENTITY_TYPE.BENEFIT,
      byField: 'verifiedBy', atField: 'verifiedAt', action: AUDIT_ACTION.VERIFY, sign: true,
    }), {
    params: t.Object({ id: t.Numeric() }),
    body: t.Object({ expectedUpdatedAt: t.Optional(t.String()) }),
    detail: { tags: ['benefits'], summary: 'Verify a benefit (MANAGER+; verifier = caller, time = UTC now)' },
  })

  // ─── POST /benefits/:id/unverify — MANAGER+ ─────────────────────────────────
  .post('/:id/unverify', ({ user, params, body, set }) =>
    applySignOff(user, params.id, body, set, {
      table: benefits, label: 'Benefit', entityType: ENTITY_TYPE.BENEFIT,
      byField: 'verifiedBy', atField: 'verifiedAt', action: AUDIT_ACTION.UNVERIFY, sign: false,
    }), {
    params: t.Object({ id: t.Numeric() }),
    body: t.Object({ expectedUpdatedAt: t.Optional(t.String()) }),
    detail: { tags: ['benefits'], summary: 'Withdraw a benefit verification (MANAGER+)' },
  })

  // ─── DELETE /benefits/:id — soft archive ─────────────────────────────────────
  .delete('/:id', async ({ user, params, set }) => {
    requireRole(user, ROLE.MANAGER)
    const [existing] = await db
      .select()
      .from(benefits)
      .where(and(eq(benefits.id, params.id), eq(benefits.tenantId, user.tenantId)))
      .limit(1)

    if (!existing) {
      set.status = 404
      return { success: false, error: { code: 'NOT_FOUND', message: 'Benefit not found' } }
    }

    requireTenant(user, existing.tenantId)

    if (existing.archivedAt) return { success: true, data: { message: 'Already archived' } }

    await withTransaction(async () => {
      await db.update(benefits)
        .set({ archivedAt: new Date(), archivedBy: user.sub })
        .where(eq(benefits.id, params.id))

      await writeAudit({
        tenantId:   user.tenantId,
        entityType: ENTITY_TYPE.BENEFIT,
        entityId:   params.id,
        action:     AUDIT_ACTION.DELETE,
        actorId:    user.sub,
      })
    })

    return { success: true, data: { message: 'Benefit archived' } }
  }, {
    params: t.Object({ id: t.Numeric() }),
    detail: { tags: ['benefits'], summary: 'Archive benefit (soft delete)' },
  })
