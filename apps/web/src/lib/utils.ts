import { type ClassValue, clsx } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/** Format a UTC ISO string as local YYYY-MM-DD HH:mm:ss */
export function fmtDateTime(iso: string | Date | null | undefined): string {
  if (!iso) return '—'
  const d = typeof iso === 'string' ? new Date(iso) : iso
  const pad = (n: number) => String(n).padStart(2, '0')
  return (
    `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ` +
    `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
  )
}

/** Format as YYYY-MM-DD only */
export function fmtDate(iso: string | Date | null | undefined): string {
  if (!iso) return '—'
  const d = typeof iso === 'string' ? new Date(iso) : iso
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/**
 * Format a UTC ISO string as local `yyyy-MM-dd` for use in form `value=` props.
 * Returns '' for empty input (unlike `fmtDate` which returns '—' for display).
 * Avoids the .slice(0,10) anti-pattern that shows the UTC date instead of
 * the viewer's local date.
 */
export function fmtDateForInput(iso: string | Date | null | undefined): string {
  if (!iso) return ''
  const d = typeof iso === 'string' ? new Date(iso) : iso
  if (Number.isNaN(d.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/**
 * Format a UTC ISO string as local `yyyy-MM-dd HH:mm:ss` for DateTimeInput
 * `value=` props. Returns '' for empty input.
 */
export function fmtDateTimeForInput(iso: string | Date | null | undefined): string {
  if (!iso) return ''
  const d = typeof iso === 'string' ? new Date(iso) : iso
  if (Number.isNaN(d.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return (
    `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ` +
    `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
  )
}

/** Whether a due date is in the past */
export function isOverdue(dueDate: string | Date | null | undefined): boolean {
  if (!dueDate) return false
  return new Date(dueDate) < new Date()
}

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

