/**
 * apps/api/src/lib/pagination.ts
 *
 * The same page / pageSize query and `pagination` response block as /items.
 */

import { t } from 'elysia'
import { DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE } from '@kaizen/shared'

export const pageQuery = {
  page:     t.Optional(t.Numeric()),
  pageSize: t.Optional(t.Numeric()),
}

export function readPage(query: { page?: number; pageSize?: number }) {
  const page     = Math.max(1, query.page ?? 1)
  const pageSize = Math.min(MAX_PAGE_SIZE, Math.max(1, query.pageSize ?? DEFAULT_PAGE_SIZE))
  return { page, pageSize, offset: (page - 1) * pageSize }
}

export function pageInfo(page: number, pageSize: number, total: number) {
  return { page, pageSize, total, totalPages: Math.ceil(total / pageSize) }
}
