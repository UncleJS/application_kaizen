/**
 * apps/api/src/lib/overdue.ts
 *
 * One definition of "overdue action", shared by the actions list filter and
 * the dashboard: the due date is before today (UTC) and the action is still
 * open, that is its status is neither complete nor cancelled.
 *
 * The status check reads the status code, not completedAt: a cancelled action
 * never gets a completedAt, so a completedAt check alone kept cancelled
 * actions overdue for good.
 */

import { and, isNotNull, sql, type SQL } from 'drizzle-orm'
import { actions } from '@kaizen/db'
import { ACTION_DONE_STATUSES } from '@kaizen/shared'

/** The action's status is not one of the done statuses (complete, cancelled). */
export function actionIsOpen(): SQL {
  // Internal constants (lower-case codes), not user input: safe to inline.
  const done = sql.raw(ACTION_DONE_STATUSES.map((code) => `'${code.replace(/[^a-z_]/g, '')}'`).join(', '))
  return sql`${actions.statusId} NOT IN (
    SELECT done_status.id FROM lkp_status AS done_status
    WHERE done_status.entity_type = 'action' AND done_status.code IN (${done})
  )`
}

/** Open action whose due date is before today (UTC). */
export function actionIsOverdue(): SQL {
  return and(
    actionIsOpen(),
    isNotNull(actions.dueDate),
    sql`${actions.dueDate} < UTC_DATE()`,
  ) as SQL
}
