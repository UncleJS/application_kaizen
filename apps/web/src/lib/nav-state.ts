/**
 * Sidebar group open/closed state, kept in localStorage so each group
 * stays the way the user left it across page loads. Stored as one JSON
 * object keyed by group id; a group with no entry is closed (the default).
 */
export const NAV_GROUPS_STORAGE_KEY = 'kaizen-sidebar-groups'

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>

function defaultStorage(): StorageLike | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

/** Parse a stored value; anything that is not an object of booleans is ignored. */
export function parseNavGroupState(raw: string | null): Record<string, boolean> {
  if (!raw) return {}
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {}
    const out: Record<string, boolean> = {}
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof v === 'boolean') out[k] = v
    }
    return out
  } catch {
    return {}
  }
}

export function readNavGroupState(storage: StorageLike | null = defaultStorage()): Record<string, boolean> {
  if (!storage) return {}
  try {
    return parseNavGroupState(storage.getItem(NAV_GROUPS_STORAGE_KEY))
  } catch {
    return {}
  }
}

export function writeNavGroupState(
  state: Record<string, boolean>,
  storage: StorageLike | null = defaultStorage(),
): void {
  if (!storage) return
  try {
    storage.setItem(NAV_GROUPS_STORAGE_KEY, JSON.stringify(state))
  } catch {
    // Private mode or blocked storage: the state still applies for this page.
  }
}
