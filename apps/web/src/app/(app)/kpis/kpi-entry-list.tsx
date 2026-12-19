/**
 * KpiEntryList: the data points of one KPI, newest first, with their notes.
 * Contributors can correct an entry inline (value, recorded date, note);
 * managers can archive one. Archived entries disappear from the list and
 * the chart (the API filters them out).
 */

import { useState } from 'react'
import { api, isStaleWriteError } from '@/lib/api'
import { fmtDate, fmtDateForInput } from '@/lib/utils'
import { parseDateOnly } from '@/lib/dates'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { DateOnlyInput } from '@/components/ui/date-only-input'

const DECIMAL = /^-?\d+(\.\d+)?$/

type Entry = Record<string, unknown>

type Draft = { value: string; recordedAt: string; note: string }

export function KpiEntryList({
  kpiId,
  entries,
  canEdit,
  canArchive,
  onChanged,
}: {
  kpiId: number
  entries: Entry[]
  canEdit: boolean
  canArchive: boolean
  /** Reload the entries (after a save, an archive or a stale write). */
  onChanged: () => void
}) {
  const [editingId, setEditingId] = useState<number | null>(null)
  const [draft, setDraft] = useState<Draft>({ value: '', recordedAt: '', note: '' })
  const [busyId, setBusyId] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)

  if (entries.length === 0) return null

  function startEdit(entry: Entry) {
    setError(null)
    setEditingId(Number(entry.id))
    setDraft({
      value:      String(entry.value ?? ''),
      recordedAt: fmtDateForInput(entry.recordedAt as string | null),
      note:       String(entry.note ?? ''),
    })
  }

  async function save(entry: Entry) {
    const value = draft.value.trim()
    if (!DECIMAL.test(value)) {
      setError('Value must be a number.')
      return
    }
    if (!parseDateOnly(draft.recordedAt)) {
      setError('Recorded date must be yyyy-MM-dd.')
      return
    }
    const entryId = Number(entry.id)
    setBusyId(entryId)
    setError(null)
    try {
      await api.kpis.updateEntry(kpiId, entryId, {
        value,
        recordedAt: draft.recordedAt,
        note: draft.note.trim() === '' ? null : draft.note,
        expectedUpdatedAt: String(entry.updatedAt ?? ''),
      })
      setEditingId(null)
      onChanged()
    } catch (e) {
      if (isStaleWriteError(e)) {
        setError('This entry was changed by someone else. The list has been reloaded; edit it again.')
        setEditingId(null)
        onChanged()
      } else {
        setError(e instanceof Error ? e.message : 'Could not save the entry.')
      }
    } finally {
      setBusyId(null)
    }
  }

  async function archive(entry: Entry) {
    if (!confirm(`Archive the entry from ${fmtDate(String(entry.recordedAt ?? ''))}?`)) return
    const entryId = Number(entry.id)
    setBusyId(entryId)
    setError(null)
    try {
      await api.kpis.archiveEntry(kpiId, entryId)
      onChanged()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not archive the entry.')
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="mt-4 space-y-2">
      <p className="text-xs font-semibold uppercase tracking-wide text-foreground">Entries</p>
      {error && <p className="text-sm text-destructive">{error}</p>}
      <ul className="divide-y divide-border/50 text-sm">
        {entries.map(entry => {
          const entryId = Number(entry.id)
          const busy = busyId === entryId
          if (editingId === entryId) {
            return (
              <li key={entryId} className="py-2 space-y-2">
                <div className="grid grid-cols-2 gap-2">
                  <Input
                    aria-label="Value"
                    inputMode="decimal"
                    value={draft.value}
                    onChange={e => setDraft(d => ({ ...d, value: e.target.value }))}
                  />
                  <DateOnlyInput
                    value={draft.recordedAt}
                    onChange={v => setDraft(d => ({ ...d, recordedAt: v }))}
                  />
                </div>
                <Textarea
                  aria-label="Note"
                  rows={2}
                  placeholder="Note (optional)"
                  value={draft.note}
                  onChange={e => setDraft(d => ({ ...d, note: e.target.value }))}
                />
                <div className="flex gap-2">
                  <Button size="sm" onClick={() => save(entry)} disabled={busy}>
                    {busy ? 'Saving…' : 'Save'}
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => setEditingId(null)} disabled={busy}>
                    Cancel
                  </Button>
                </div>
              </li>
            )
          }
          return (
            <li key={entryId} className="py-2">
              <div className="flex items-center gap-2">
                <span className="text-foreground w-24 shrink-0">{fmtDate(String(entry.recordedAt ?? ''))}</span>
                <span className="font-semibold flex-1">{String(entry.value ?? '')}</span>
                {canEdit && (
                  <Button size="sm" variant="ghost" className="h-7 px-2" onClick={() => startEdit(entry)} disabled={busy || editingId !== null}>
                    Edit
                  </Button>
                )}
                {canArchive && (
                  <Button size="sm" variant="ghost" className="h-7 px-2 text-destructive" onClick={() => archive(entry)} disabled={busy || editingId !== null}>
                    {busy ? 'Archiving…' : 'Archive'}
                  </Button>
                )}
              </div>
              {!!entry.note && (
                <p className="mt-0.5 text-xs text-foreground whitespace-pre-wrap">{String(entry.note)}</p>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
