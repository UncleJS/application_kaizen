/**
 * useRecordVersion — optimistic-concurrency bookkeeping for one record.
 *
 * The API rejects a PATCH whose `expectedUpdatedAt` differs from the stored
 * `updatedAt` with 409 STALE_WRITE. This hook:
 *   - remembers the record's `updatedAt` as loaded (and the latest record),
 *   - adds it to a request body with `withVersion(body)`,
 *   - takes the fresh `updatedAt` from each successful response with
 *     `accept(res)`, so consecutive saves on the same page keep working,
 *   - flips `stale` on a 409 so the page can show <StaleWriteBanner>.
 *
 * Usage:
 *   const version = useRecordVersion(record)
 *   const { mutate } = useMutation(
 *     (body: Record<string, unknown>) => api.items.update(id, version.withVersion(body)),
 *     { onError: version.onError },
 *   )
 *   const res = await mutate(body)
 *   if (res) version.accept(res)
 */

import { useCallback, useEffect, useRef, useState } from 'react'
import { isStaleWriteError, unwrapRecord, versionOf } from '@/lib/api'

export type RecordVersion = {
  /** The latest server copy of the record (loaded or from the last save). */
  record:      Record<string, unknown>
  /** `updatedAt` to send as `expectedUpdatedAt`. */
  expected:    () => string
  withVersion: <B extends Record<string, unknown>>(body: B) => B & { expectedUpdatedAt: string }
  /** Take the updated record from a successful response. */
  accept:      (res: unknown) => Record<string, unknown>
  /** Pass to useMutation's onError: returns true for a stale write. */
  onError:     (e: unknown) => boolean
  stale:       boolean
  clearStale:  () => void
}

export function useRecordVersion(loaded: Record<string, unknown> | null | undefined): RecordVersion {
  const [record, setRecord] = useState<Record<string, unknown>>(loaded ?? {})
  const versionRef = useRef<string>(versionOf(loaded))
  const [stale, setStale] = useState(false)

  // A (re)load replaces the version: this is the copy the form now shows.
  useEffect(() => {
    if (loaded && Object.keys(loaded).length > 0) {
      versionRef.current = versionOf(loaded)
      setRecord(loaded)
      setStale(false)
    }
  }, [loaded])

  const expected = useCallback(() => versionRef.current, [])

  const withVersion = useCallback(
    <B extends Record<string, unknown>>(body: B) => ({ ...body, expectedUpdatedAt: versionRef.current }),
    [],
  )

  const accept = useCallback((res: unknown) => {
    let next: Record<string, unknown> = {}
    try { next = unwrapRecord(res) } catch { next = {} }
    const v = versionOf(next)
    if (v) {
      versionRef.current = v
      setRecord(prev => ({ ...prev, ...next }))
    }
    return next
  }, [])

  const onError = useCallback((e: unknown) => {
    if (isStaleWriteError(e)) {
      setStale(true)
      return true
    }
    return false
  }, [])

  const clearStale = useCallback(() => setStale(false), [])

  return { record, expected, withVersion, accept, onError, stale, clearStale }
}
