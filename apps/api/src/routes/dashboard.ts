import { Elysia, t } from 'elysia'
import { db } from '../lib/db'
import { authGuard } from '../middleware/auth'
import {
  items, actions, auditLog, kaizenEvents, auditRuns, wasteObservations, benefits,
  rca, rcaContributors, lkpBenefitType, lkpWasteType, lkpRcaCategory, lkpStatus, users, vsmMaps, kpis,
} from '@kaizen/db'
import { eq, and, desc, count, isNull, isNotNull, gte, sql } from 'drizzle-orm'
import { actionIsOpen, actionIsOverdue } from '../lib/overdue'
import { ACTION_STATUS } from '@kaizen/shared'

export const dashboardRoutes = new Elysia({ prefix: '/dashboard' })
  .use(authGuard)

  // ─── GET /dashboard/overview ─────────────────────────────────────────────────
  .get('/overview', async ({ user }) => {
    const tenantId = user.tenantId
    const userId   = user.sub
    const now      = new Date()

    const openItemFilter = and(
      eq(items.tenantId, tenantId),
      eq(items.assignedTo, userId),
      isNull(items.archivedAt),
      isNull(items.closedAt),
    )
    // Overdue = past due and still open (not complete, not cancelled).
    const overdueActionFilter = and(
      eq(actions.tenantId, tenantId),
      isNull(actions.archivedAt),
      actionIsOverdue(),
    )
    const activeKaizenFilter = and(
      eq(kaizenEvents.tenantId, tenantId),
      isNull(kaizenEvents.archivedAt),
    )

    const [
      myItems,
      openByType,
      overdueActions,
      recentActivity,
      itemsByStatus,
      teamWorkload,
      upcomingDueDates,
      latestEvents,
      [{ myOpenItemCount }],
      [{ overdueActionCount }],
      [{ activeKaizenCount }],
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
        .where(openItemFilter)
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
        .where(overdueActionFilter)
        .orderBy(actions.dueDate)
        .limit(20),

      // Recent audit log activity for this tenant — with entity name resolved
      db.select({
        id:         auditLog.id,
        entityType: auditLog.entityType,
        entityId:   auditLog.entityId,
        action:     auditLog.action,
        changedBy:  auditLog.changedBy,
        changedAt:  auditLog.changedAt,
        diff:       auditLog.diff,
        entityName: sql<string | null>`(
          CASE audit_log.entity_type
            WHEN 'item'         THEN (SELECT title           FROM items              WHERE id = audit_log.entity_id LIMIT 1)
            WHEN 'action'       THEN (SELECT title           FROM actions            WHERE id = audit_log.entity_id LIMIT 1)
            WHEN 'kaizen_event' THEN (SELECT title           FROM kaizen_events      WHERE id = audit_log.entity_id LIMIT 1)
            WHEN 'vsm_map'      THEN (SELECT name            FROM vsm_maps           WHERE id = audit_log.entity_id LIMIT 1)
            WHEN 'kpi'          THEN (SELECT name            FROM kpis               WHERE id = audit_log.entity_id LIMIT 1)
            WHEN 'rca'          THEN (SELECT problem_statement FROM rca              WHERE id = audit_log.entity_id LIMIT 1)
            WHEN 'audit_run'    THEN (SELECT t.name FROM audit_runs r JOIN audit_templates t ON r.template_id = t.id WHERE r.id = audit_log.entity_id LIMIT 1)
            WHEN 'waste'        THEN (SELECT description     FROM waste_observations WHERE id = audit_log.entity_id LIMIT 1)
            WHEN 'tenant'       THEN (SELECT name            FROM tenants            WHERE id = audit_log.entity_id LIMIT 1)
            WHEN 'user'         THEN (SELECT TRIM(CONCAT(COALESCE(first_name,''), ' ', COALESCE(last_name,''))) FROM users WHERE id = audit_log.entity_id LIMIT 1)
            ELSE NULL
          END
        )`,
        changedByName: sql<string | null>`(
          SELECT TRIM(CONCAT(COALESCE(first_name, ''), ' ', COALESCE(last_name, '')))
          FROM users WHERE id = audit_log.changed_by LIMIT 1
        )`,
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
          sql`${items.dueDate} >= UTC_DATE()`,
          sql`${items.dueDate} < UTC_DATE() + INTERVAL 15 DAY`,
        ))
        .orderBy(items.dueDate)
        .limit(10),

      // Latest kaizen events
      db.select()
        .from(kaizenEvents)
        .where(activeKaizenFilter)
        .orderBy(desc(kaizenEvents.startDate))
        .limit(5),

      db.select({ myOpenItemCount: count() }).from(items).where(openItemFilter),
      db.select({ overdueActionCount: count() }).from(actions).where(overdueActionFilter),
      db.select({ activeKaizenCount: count() }).from(kaizenEvents).where(activeKaizenFilter),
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
        myOpenItemCount: Number(myOpenItemCount),
        overdueActionCount: Number(overdueActionCount),
        activeKaizenCount: Number(activeKaizenCount),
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
    const now      = new Date()

    const [
      pipelineOpened,
      pipelineClosed,
      benefitRealised,
      rcaThemes,
      wasteHeatmap,
      actionsOpen,
      actionsOverdue,
      actionsClosed,
      actionsCancelled,
      sTrends,
      ownerHealth,
    ] = await Promise.all([

      // ── 1a. Pipeline: items opened per month ──────────────────────────────────
      db.select({
        month:  sql<string>`DATE_FORMAT(created_at_UTC, '%Y-%m')`,
        opened: count(),
      })
        .from(items)
        .where(and(
          eq(items.tenantId, tenantId),
          isNull(items.archivedAt),
          gte(items.createdAt, since),
        ))
        .groupBy(sql`DATE_FORMAT(created_at_UTC, '%Y-%m')`),

      // ── 1b. Pipeline: items closed per month ──────────────────────────────────
      db.select({
        month:  sql<string>`DATE_FORMAT(closed_at_UTC, '%Y-%m')`,
        closed: count(),
      })
        .from(items)
        .where(and(
          eq(items.tenantId, tenantId),
          isNull(items.archivedAt),
          isNotNull(items.closedAt),
          gte(items.closedAt, since),
        ))
        .groupBy(sql`DATE_FORMAT(closed_at_UTC, '%Y-%m')`),

      // ── 2. Benefit realisation: per benefit type AND unit ─────────────────────
      // Values are free-text columns, so only numeric ones are summed, and only
      // within one unit (adding hours to euros means nothing). target/actual
      // sum the benefits that have BOTH a numeric target and a numeric actual,
      // so the two bars compare like with like. Counts show how many benefits
      // the row covers, how many have an actual, and how many are verified.
      (() => {
        // No '?' in the pattern: keep it free of placeholder characters.
        const numeric = (col: typeof benefits.targetValue | typeof benefits.actualValue) =>
          sql`(TRIM(${col}) REGEXP '^-{0,1}[0-9]+([.][0-9]+){0,1}$')`
        const paired = sql`(${numeric(benefits.targetValue)} AND ${numeric(benefits.actualValue)})`
        const unit   = sql<string>`COALESCE(NULLIF(TRIM(${benefits.unit}), ''), '')`
        return db.select({
          benefitType: lkpBenefitType.label,
          unit,
          benefits:    count(),
          withActual:  sql<number>`SUM(CASE WHEN ${numeric(benefits.actualValue)} THEN 1 ELSE 0 END)`,
          verified:    sql<number>`SUM(CASE WHEN ${benefits.verifiedAt} IS NOT NULL THEN 1 ELSE 0 END)`,
          compared:    sql<number>`SUM(CASE WHEN ${paired} THEN 1 ELSE 0 END)`,
          target:      sql<number>`COALESCE(SUM(CASE WHEN ${paired} THEN CAST(TRIM(${benefits.targetValue}) AS DECIMAL(19,4)) END), 0)`,
          actual:      sql<number>`COALESCE(SUM(CASE WHEN ${paired} THEN CAST(TRIM(${benefits.actualValue}) AS DECIMAL(19,4)) END), 0)`,
        })
          .from(benefits)
          .innerJoin(lkpBenefitType, eq(benefits.benefitTypeId, lkpBenefitType.id))
          .where(and(
            eq(benefits.tenantId, tenantId),
            isNull(benefits.archivedAt),
            gte(benefits.createdAt, since),
          ))
          .groupBy(benefits.benefitTypeId, lkpBenefitType.label, unit)
          .orderBy(lkpBenefitType.label, unit)
          .then(rows => rows.map(row => ({
            benefitType: row.benefitType,
            unit:        row.unit,
            benefits:    Number(row.benefits),
            withActual:  Number(row.withActual ?? 0),
            verified:    Number(row.verified ?? 0),
            compared:    Number(row.compared ?? 0),
            target:      Number(row.target ?? 0),
            actual:      Number(row.actual ?? 0),
          })))
      })(),

      // ── 3. RCA Themes: contributors grouped by fishbone category ──────────────
      db.select({
        category: lkpRcaCategory.label,
        count:    count(),
      })
        .from(rcaContributors)
        .innerJoin(rca, eq(rcaContributors.rcaId, rca.id))
        .innerJoin(lkpRcaCategory, eq(rcaContributors.categoryId, lkpRcaCategory.id))
        .where(and(
          eq(rca.tenantId, tenantId),
          isNull(rca.archivedAt),
          isNull(rcaContributors.archivedAt),
          gte(rcaContributors.createdAt, since),
        ))
        .groupBy(rcaContributors.categoryId, lkpRcaCategory.label),

      // ── 4. Waste Heatmap: observations grouped by waste type label ─────────────
      db.select({
        wasteType: lkpWasteType.label,
        count:     count(),
      })
        .from(wasteObservations)
        .innerJoin(lkpWasteType, eq(wasteObservations.wasteTypeId, lkpWasteType.id))
        .where(and(
          eq(wasteObservations.tenantId, tenantId),
          isNull(wasteObservations.archivedAt),
          gte(wasteObservations.observedAt, since),
        ))
        .groupBy(wasteObservations.wasteTypeId, lkpWasteType.label)
        .orderBy(desc(count())),

      // ── 5a. Actions Health: open (not complete/cancelled, not overdue) ────────
      db.select({ total: count() })
        .from(actions)
        .where(and(
          eq(actions.tenantId, tenantId),
          isNull(actions.archivedAt),
          actionIsOpen(),
          sql`(${actions.dueDate} IS NULL OR ${actions.dueDate} >= UTC_DATE())`,
        )),

      // ── 5b. Actions Health: overdue (open and past due) ───────────────────────
      db.select({ total: count() })
        .from(actions)
        .where(and(
          eq(actions.tenantId, tenantId),
          isNull(actions.archivedAt),
          actionIsOverdue(),
        )),

      // ── 5c. Actions Health: closed/completed ──────────────────────────────────
      db.select({ total: count() })
        .from(actions)
        .where(and(
          eq(actions.tenantId, tenantId),
          isNull(actions.archivedAt),
          isNotNull(actions.completedAt),
          gte(actions.completedAt, since),
        )),

      // ── 5d. Actions Health: cancelled in the window ───────────────────────────
      // Cancelled is a final status with no timestamp of its own, so the last
      // update stands in for when it was cancelled.
      db.select({ total: count() })
        .from(actions)
        .innerJoin(lkpStatus, eq(actions.statusId, lkpStatus.id))
        .where(and(
          eq(actions.tenantId, tenantId),
          isNull(actions.archivedAt),
          eq(lkpStatus.entityType, 'action'),
          eq(lkpStatus.code, ACTION_STATUS.CANCELLED),
          gte(actions.updatedAt, since),
        )),

      // ── 6. 5S Score Trend: monthly avg percentage ─────────────────────────────
      db.select({
        month: sql<string>`DATE_FORMAT(conducted_at_UTC, '%Y-%m')`,
        avg:   sql<number>`ROUND(AVG(total_score / NULLIF(max_score, 0) * 100), 1)`,
      })
        .from(auditRuns)
        .where(and(
          eq(auditRuns.tenantId, tenantId),
          isNull(auditRuns.archivedAt),
          isNotNull(auditRuns.conductedAt),
          isNotNull(auditRuns.totalScore),
          isNotNull(auditRuns.maxScore),
          gte(auditRuns.conductedAt, since),
        ))
        .groupBy(sql`DATE_FORMAT(conducted_at_UTC, '%Y-%m')`)
        .orderBy(sql`DATE_FORMAT(conducted_at_UTC, '%Y-%m')`),

      // ── 7. Ownership Health: top 10 owners by open item count ─────────────────
      db.select({
        userId:    users.id,
        firstName: users.firstName,
        lastName:  users.lastName,
        email:     users.email,
        open:    sql<number>`SUM(CASE WHEN closed_at_UTC IS NULL AND (${items.dueDate} IS NULL OR ${items.dueDate} >= UTC_DATE()) THEN 1 ELSE 0 END)`,
        overdue: sql<number>`SUM(CASE WHEN closed_at_UTC IS NULL AND ${items.dueDate} IS NOT NULL AND ${items.dueDate} < UTC_DATE() THEN 1 ELSE 0 END)`,
      })
        .from(items)
        .innerJoin(users, eq(items.assignedTo, users.id))
        .where(and(
          eq(items.tenantId, tenantId),
          isNull(items.archivedAt),
          isNull(items.closedAt),
        ))
        .groupBy(items.assignedTo, users.id, users.firstName, users.lastName, users.email)
        .orderBy(desc(count()))
        .limit(10),
    ])

    // ── Merge pipeline opened + closed into a single {month, opened, closed}[] ──
    const monthMap = new Map<string, { month: string; opened: number; closed: number }>()
    for (const row of pipelineOpened) {
      monthMap.set(row.month, { month: row.month, opened: Number(row.opened), closed: 0 })
    }
    for (const row of pipelineClosed) {
      const existing = monthMap.get(row.month)
      if (existing) {
        existing.closed = Number(row.closed)
      } else {
        monthMap.set(row.month, { month: row.month, opened: 0, closed: Number(row.closed) })
      }
    }
    const pipeline = Array.from(monthMap.values()).sort((a, b) => a.month.localeCompare(b.month))

    return {
      success: true,
      data: {
        pipeline,
        benefitRealised,
        rcaThemes,
        wasteHeatmap,
        actionsHealth: {
          open:    Number(actionsOpen[0]?.total    ?? 0),
          overdue: Number(actionsOverdue[0]?.total ?? 0),
          closed:  Number(actionsClosed[0]?.total  ?? 0),
          cancelled: Number(actionsCancelled[0]?.total ?? 0),
        },
        sTrends,
        ownerHealth:   ownerHealth,
        windowDays:    days,
        since:         since.toISOString(),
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
