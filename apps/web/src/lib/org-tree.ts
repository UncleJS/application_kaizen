/**
 * Helpers for the process-area hierarchy (process_areas.parent_id) and the
 * optional "none" choice in admin pickers. Pure functions, so they can be
 * unit-tested without a browser.
 */

/** Select value meaning "no parent area" / "no team leader". Radix Select cannot use "". */
export const NONE_VALUE: string = 'none'

export type AreaNode = {
  id: number
  name: string
  parentId: number | null
  tenantId: number
}

/** Normalise an /areas row into an AreaNode. */
export function toAreaNode(row: Record<string, unknown>): AreaNode {
  const parent = row.parentId
  return {
    id:       Number(row.id),
    name:     String(row.name ?? ''),
    parentId: parent === null || parent === undefined || parent === '' ? null : Number(parent),
    tenantId: Number(row.tenantId),
  }
}

/** The area itself plus every area below it (children, grandchildren, …). */
export function areaSubtreeIds(areas: AreaNode[], rootId: number): Set<number> {
  const out = new Set<number>([rootId])
  let added = true
  while (added) {
    added = false
    for (const a of areas) {
      if (a.parentId !== null && out.has(a.parentId) && !out.has(a.id)) {
        out.add(a.id)
        added = true
      }
    }
  }
  return out
}

/**
 * Areas that may be chosen as the parent: same tenant, and, when editing,
 * not the area itself or one of its own sub-areas (that would make a loop,
 * which the API also refuses with PARENT_CYCLE).
 */
export function parentAreaOptions(
  areas: AreaNode[],
  opts: { tenantId: number; editingId?: number },
): AreaNode[] {
  const blocked = opts.editingId !== undefined ? areaSubtreeIds(areas, opts.editingId) : new Set<number>()
  return areas
    .filter(a => a.tenantId === opts.tenantId && !blocked.has(a.id))
    .sort((a, b) => areaPath(areas, a.id).localeCompare(areaPath(areas, b.id)))
}

/**
 * Full path of an area, e.g. "Plant 1 › Line 3". Stops at a missing or
 * archived parent and guards against an existing loop in the data.
 */
export function areaPath(areas: AreaNode[], id: number): string {
  const byId = new Map(areas.map(a => [a.id, a]))
  const names: string[] = []
  const seen = new Set<number>()
  let current = byId.get(id)
  while (current && !seen.has(current.id)) {
    seen.add(current.id)
    names.unshift(current.name)
    current = current.parentId !== null ? byId.get(current.parentId) : undefined
  }
  return names.join(' › ')
}

/** Turn a Select value into the API value: a number, or null for "none". */
export function selectToId(value: string): number | null {
  if (!value || value === NONE_VALUE) return null
  const n = Number(value)
  return Number.isFinite(n) && n > 0 ? n : null
}

/** Turn a stored id into a Select value. */
export function idToSelect(id: unknown): string {
  if (id === null || id === undefined || id === '') return NONE_VALUE
  const n = Number(id)
  return Number.isFinite(n) && n > 0 ? String(n) : NONE_VALUE
}

export type UserOption = {
  id: number
  name: string
  tenantId: number
  isActive: boolean
}

/** Normalise a /users row into a UserOption. The name falls back to the email. */
export function toUserOption(row: Record<string, unknown>): UserOption {
  const name = [row.firstName, row.lastName]
    .map(v => (typeof v === 'string' ? v.trim() : ''))
    .filter(Boolean)
    .join(' ')
  return {
    id:       Number(row.id),
    name:     name || String(row.email ?? `User ${String(row.id ?? '')}`),
    tenantId: Number(row.tenantId),
    isActive: row.isActive === true || row.isActive === 1,
  }
}

/**
 * Users who may lead a team: active members of the team's tenant (the API
 * refuses anyone else with INVALID_LEADER). The current leader stays in the
 * list even if inactive, so opening the edit form does not drop them.
 */
export function leaderOptions(
  users: UserOption[],
  opts: { tenantId: number; currentLeaderId?: number | null },
): UserOption[] {
  return users
    .filter(u => u.tenantId === opts.tenantId && (u.isActive || u.id === opts.currentLeaderId))
    .sort((a, b) => a.name.localeCompare(b.name))
}
