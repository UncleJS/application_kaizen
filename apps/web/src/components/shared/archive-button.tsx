import { useState } from 'react'
import { Button } from '@/components/ui/button'

export function ArchiveButton({
  noun,
  archive,
  onDone,
}: {
  noun: string
  archive: () => Promise<unknown>
  onDone: () => void
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  return (
    <>
      <Button
        type="button"
        variant="destructive"
        size="sm"
        disabled={busy}
        onClick={async () => {
          if (!confirm(`Archive this ${noun}?`)) return
          setBusy(true)
          setError(null)
          try {
            await archive()
            onDone()
          } catch (err) {
            setError(err instanceof Error ? err.message : 'Could not archive.')
          } finally {
            setBusy(false)
          }
        }}
      >
        {busy ? 'Archiving…' : 'Archive'}
      </Button>
      {error && <p className="text-sm text-destructive">{error}</p>}
    </>
  )
}
