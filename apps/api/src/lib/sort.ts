// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 UncleJS
import { asc, desc, sql, type AnyColumn, type SQL } from 'drizzle-orm'
import { lkpStatus, processAreas, users } from '@kaizen/db'

// Helpers for server-side list sorting (?sort=…&order=asc|desc). Lookup and
// user columns are ordered through correlated subqueries so list queries keep
// their plain `select()` row shape.

type Order = SQL | AnyColumn

/** Order by the lookup's sort order (lkp_status.sort_order). */
export const statusOrder = (statusId: AnyColumn): SQL =>
  sql`(SELECT ${lkpStatus.sortOrder} FROM ${lkpStatus} WHERE ${lkpStatus.id} = ${statusId})`

/** Order by process area name. */
export const areaName = (areaId: AnyColumn): SQL =>
  sql`(SELECT ${processAreas.name} FROM ${processAreas} WHERE ${processAreas.id} = ${areaId})`

/** Order by a user's first name, then last name. */
export const userNames = (userId: AnyColumn): SQL[] => [
  sql`(SELECT ${users.firstName} FROM ${users} WHERE ${users.id} = ${userId})`,
  sql`(SELECT ${users.lastName} FROM ${users} WHERE ${users.id} = ${userId})`,
]

/** Build an ORDER BY list: each column in the requested direction, then the id tiebreaker. */
export function buildOrderBy(cols: Order[], order: 'asc' | 'desc' | undefined, tiebreaker: AnyColumn): SQL[] {
  const dir = order === 'desc' ? desc : asc
  return [...cols.map((c) => dir(c)), dir(tiebreaker)]
}
