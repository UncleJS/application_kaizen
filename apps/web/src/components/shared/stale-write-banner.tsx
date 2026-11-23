import { useState } from 'react'
import { AlertTriangle, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'

/**
 * Shown when a save is rejected with 409 STALE_WRITE: someone else changed
 * the record after this page loaded it. The form stays mounted with the
 * user's input so they can copy it; "Reload" fetches the latest version and
 * discards the local edits.
 */
export function StaleWriteBanner({
  stale,
  onReload,
  noun = 'record',
}: {
  stale:    boolean
  onReload: () => void | Promise<unknown>
  noun?:    string
}) {
  const [reloading, setReloading] = useState(false)
  if (!stale) return null

  async function reload() {
    setReloading(true)
    try { await onReload() } finally { setReloading(false) }
  }

  return (
    <div
      role="alert"
      data-testid="stale-write-banner"
      className="flex items-start gap-3 rounded-md border border-amber-500/60 bg-amber-500/10 px-4 py-3 text-sm"
    >
      <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden />
      <div className="flex-1 space-y-1">
        <p className="font-semibold">Changed by someone else</p>
        <p>
          This {noun} was changed by someone else after you opened it, so your changes were not saved.
          Your input is still shown below — copy anything you want to keep, then reload to see the latest version.
        </p>
      </div>
      <Button type="button" size="sm" variant="outline" onClick={reload} disabled={reloading}>
        <RefreshCw className="h-3.5 w-3.5" aria-hidden />
        {reloading ? 'Reloading…' : 'Reload'}
      </Button>
    </div>
  )
}
