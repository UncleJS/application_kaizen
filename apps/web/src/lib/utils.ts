import { type ClassValue, clsx } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

// Date helpers live in ./dates (the single date format/parse module).
// Re-exported here so existing `@/lib/utils` imports keep working.
export {
  fmtDateTime, fmtDate, fmtDateForInput, fmtDateTimeForInput,
  utcToLocalDateTime, localDateTimeToUtcIso, localToday, localNow, isOverdue,
} from './dates'

// ─── RBAC helpers (mirrors backend ROLE_RANK / requireRole) ──────────────────

export const ROLE_RANK: Record<string, number> = {
  super_admin: 50,
  admin:       40,
  manager:     30,
  contributor: 20,
  viewer:      10,
}

/** Returns true if roleCode meets or exceeds minRole */
export function hasRole(roleCode: string | undefined | null, minRole: string): boolean {
  return (ROLE_RANK[roleCode ?? ''] ?? 0) >= (ROLE_RANK[minRole] ?? 0)
}

