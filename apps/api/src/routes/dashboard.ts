import { Elysia, t } from 'elysia'
import { db } from '../lib/db'
import { authGuard } from '../middleware/auth'
import { items, actions, auditLog, kaizenEvents, auditRuns, wasteObservations, benefits } from '@kaizen/db'
import { eq, and, desc, count, isNull, lte, gte, sql } from 'drizzle-orm'
import { ENTITY_TYPE } from '@kaizen/shared'

export const dashboardRoutes = new Elysia({ prefix: '/dashboard' })
  .use(authGuard)

  // ─── GET /dashboard/overview ─────────────────────────────────────────────────
  .get('/overview', async ({ user }) => {
    const tenantId = user.tenantId
    const userId   = user.sub
    const now      = new Date()

    const [
      myItems,
      openByType,
      overdueActions,
      recentActivity,
      itemsByStatus,
      teamWorkload,
      upcomingDueDates,
      latestEvents,
    ] = await Promise.all([

      // My open items (assigned to me, not archived)
      db.select({
        id:        items.id,
        refNumber: items.refNumber,
        title:     items.title,
        statusId:  items.statusId,
        dueDate:   items.dueDate,
      })
        .from(items)
        .where(and(
          eq(items.tenantId, tenantId),
          eq(items.assignedTo, userId),
          isNull(items.archivedAt),
          isNull(items.closedAt),
        ))
        .orderBy(desc(items.createdAt))
        .limit(10),

      // Open items grouped by item_type_id
      db.select({
        itemTypeId: items.itemTypeId,
        total:      count(),
      })
        .from(items)
        .where(and(
          eq(items.tenantId, tenantId),
          isNull(items.archivedAt),
          isNull(items.closedAt),
        ))
        .groupBy(items.itemTypeId),

      // Overdue open actions
      db.select({
        id:         actions.id,
        title:      actions.title,
        dueDate:    actions.dueDate,
        assignedTo: actions.assignedTo,
        itemId:     actions.itemId,
      })
        .from(actions)
        .where(and(
          eq(actions.tenantId, tenantId),
          isNull(actions.archivedAt),
          isNull(actions.completedAt),
          lte(actions.dueDate, now),
        ))
        .orderBy(actions.dueDate)
        .limit(20),

      // Recent audit log activity for this tenant
      db.select({
        id:         auditLog.id,
        entityType: auditLog.entityType,
        entityId:   auditLog.entityId,
        action:     auditLog.action,
        changedBy:  auditLog.changedBy,
        changedAt:  auditLog.changedAt,
        diff:       auditLog.diff,
      })
        .from(auditLog)
        .where(eq(auditLog.tenantId, tenantId))
        .orderBy(desc(auditLog.changedAt))
        .limit(15),

      // Items grouped by statusId
      db.select({
        statusId: items.statusId,
        total:    count(),
      })
        .from(items)
        .where(and(
          eq(items.tenantId, tenantId),
          isNull(items.archivedAt),
        ))
        .groupBy(items.statusId),

      // Open items grouped by assignedTo (team workload)
      db.select({
        assignedTo: items.assignedTo,
        total:      count(),
      })
        .from(items)
        .where(and(
          eq(items.tenantId, tenantId),
          isNull(items.archivedAt),
          isNull(items.closedAt),
        ))
        .groupBy(items.assignedTo)
        .orderBy(desc(count()))
        .limit(10),

      // Items with upcoming due dates (next 14 days)
      db.select({
        id:        items.id,
        refNumber: items.refNumber,
        title:     items.title,
        dueDate:   items.dueDate,
        assignedTo:items.assignedTo,
        statusId:  items.statusId,
      })
        .from(items)
        .where(and(
          eq(items.tenantId, tenantId),
          isNull(items.archivedAt),
          isNull(items.closedAt),
          gte(items.dueDate, now),
          lte(items.dueDate, new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000)),
        ))
        .orderBy(items.dueDate)
        .limit(10),

      // Latest kaizen events
      db.select()
        .from(kaizenEvents)
        .where(and(
          eq(kaizenEvents.tenantId, tenantId),
          isNull(kaizenEvents.archivedAt),
        ))
        .orderBy(desc(kaizenEvents.startDate))
        .limit(5),
    ])

    return {
      success: true,
      data: {
        myItems,
        openByType,
        overdueActions,
        recentActivity,
        itemsByStatus,
        teamWorkload,
        upcomingDueDates,
        latestEvents,
      },
    }
  }, {
    detail: {
      tags:    ['dashboard'],
      summary: 'Overview dashboard — situational awareness snapshot',
    },
  })

  // ─── GET /dashboard/stats ─────────────────────────────────────────────────────
  .get('/stats', async ({ user, query }) => {
    const tenantId = user.tenantId
    const days     = Math.min(365, Math.max(7, query.days ?? 90))
    const since    = new Date(Date.now() - days * 24 * 60 * 60 * 1000)

    const [
      pipeline,
      benefitSummary,
      rcaThemes,
      wasteHeatmap,
      actionsHealth,
      auditTrends,
      ownershipHealth,
    ] = await Promise.all([

      // Pipeline: items by status within window
      db.select({
        statusId: items.statusId,
        total:    count(),
      })
        .from(items)
        .where(and(
          eq(items.tenantId, tenantId),
          isNull(items.archivedAt),
          gte(items.createdAt, since),
        ))
        .groupBy(items.statusId),

      // Benefit realisation: count with actual vs target filled
      db.select({
        benefitTypeId: benefits.benefitTypeId,
        total:         count(),
        hasActual:     sql<number>`SUM(CASE WHEN actual_value IS NOT NULL THEN 1 ELSE 0 END)`,
      })
        .from(benefits)
        .where(and(
          eq(benefits.tenantId, tenantId),
          isNull(benefits.archivedAt),
        ))
        .groupBy(benefits.benefitTypeId),

      // Waste observations grouped by waste type (for heatmap)
      db.select({
        wasteTypeId: wasteObservations.wasteTypeId,
        areaId:      wasteObservations.areaId,
        total:       count(),
      })
        .from(wasteObservations)
        .where(and(
          eq(wasteObservations.tenantId, tenantId),
          isNull(wasteObservations.archivedAt),
          gte(wasteObservations.observedAt, since),
        ))
        .groupBy(wasteObservations.wasteTypeId, wasteObservations.areaId),

      // RCA distribution by method
      db.select({
        entityType: auditLog.entityType,
        action:     auditLog.action,
        total:      count(),
      })
        .from(auditLog)
        .where(and(
          eq(auditLog.tenantId, tenantId),
          eq(auditLog.entityType, ENTITY_TYPE.RCA),
          gte(auditLog.changedAt, since),
        ))
        .groupBy(auditLog.entityType, auditLog.action),

      // Actions health: breakdown by status
      db.select({
        statusId: actions.statusId,
        total:    count(),
      })
        .from(actions)
        .where(and(
          eq(actions.tenantId, tenantId),
          isNull(actions.archivedAt),
        ))
        .groupBy(actions.statusId),

      // 5S audit score trends: last N completed runs
      db.select({
        id:          auditRuns.id,
        conductedAt: auditRuns.conductedAt,
        totalScore:  auditRuns.totalScore,
        maxScore:    auditRuns.maxScore,
        areaId:      auditRuns.areaId,
      })
        .from(auditRuns)
        .where(and(
          eq(auditRuns.tenantId, tenantId),
          isNull(auditRuns.archivedAt),
          gte(auditRuns.conductedAt, since),
        ))
        .orderBy(desc(auditRuns.conductedAt))
        .limit(50),

      // Ownership health: items with no due date vs with due date
      db.select({
        hasDueDate: sql<number>`CASE WHEN due_date IS NOT NULL THEN 1 ELSE 0 END`,
        total:      count(),
      })
        .from(items)
        .where(and(
          eq(items.tenantId, tenantId),
          isNull(items.archivedAt),
          isNull(items.closedAt),
        ))
        .groupBy(sql`CASE WHEN due_date IS NOT NULL THEN 1 ELSE 0 END`),
    ])

    return {
      success: true,
      data: {
        pipeline,
        benefits:        benefitSummary,
        rcaThemes,
        waste:           wasteHeatmap,
        actions:         actionsHealth,
        auditTrends,
        ownershipHealth,
        windowDays:      days,
        since:           since.toISOString(),
      },
    }
  }, {
    query: t.Object({
      days: t.Optional(t.Numeric()),
    }),
    detail: {
      tags:    ['dashboard'],
      summary: 'Stats dashboard — trends, benefit realisation, RCA themes, waste heatmap',
    },
  })
