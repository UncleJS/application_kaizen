/**
 * Lookup gating for new/edit forms.
 *
 * Forms wait for every lookup query to finish (status 'success'), not for
 * the lists to be non-empty: an empty lookup table would otherwise leave
 * the page on "Loading options…" forever.
 */

import type { ReactNode } from 'react'

type LookupQuery = { status: 'idle' | 'loading' | 'success' | 'error'; error?: string }

/** A loading or error message while lookups are not ready, else null. */
export function lookupGate(lookups: Record<string, LookupQuery>): ReactNode | null {
  const failed = Object.entries(lookups).filter(([, q]) => q.status === 'error')
  if (failed.length > 0) {
    return (
      <div role="alert" className="text-sm text-destructive">
        Could not load options: {failed.map(([name, q]) => `${name}${q.error ? ` (${q.error})` : ''}`).join(', ')}.
      </div>
    )
  }
  if (Object.values(lookups).some((q) => q.status !== 'success')) {
    return <div className="text-sm text-foreground">Loading options…</div>
  }
  return null
}

/** A notice naming required lookup lists that loaded but are empty. */
export function MissingLookups({
  lists,
  hint = 'Ask an admin to add them under Admin → Lookups.',
}: {
  lists: Record<string, unknown[]>
  hint?: string
}) {
  const missing = Object.entries(lists).filter(([, l]) => l.length === 0).map(([name]) => name)
  if (missing.length === 0) return null
  return (
    <div
      role="status"
      data-testid="missing-lookups"
      className="rounded-md border border-amber-500/60 bg-amber-500/10 px-3 py-2 text-sm"
    >
      No {missing.join(', ')} {missing.length === 1 ? 'is' : 'are'} configured yet. {hint}
    </div>
  )
}
