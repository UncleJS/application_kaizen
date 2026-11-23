import { useState, useEffect, useCallback, useRef } from 'react'
import { isUnauthorizedError, subscribeSessionRestored } from '@/lib/api'

type State<T> =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'success'; data: T }
  | { status: 'error'; error: string; cause: unknown }

/**
 * Simple fetch hook — re-runs when deps change.
 *
 * Every run gets a sequence number; a response that arrives after a newer
 * run started is dropped, so a slow older search can never overwrite the
 * results of a newer one. Responses that arrive after unmount are dropped too.
 */
export function useQuery<T>(
  fetcher: () => Promise<T>,
  deps: unknown[] = [],
) {
  const [state, setState] = useState<State<T>>({ status: 'idle' })
  const seq = useRef(0)
  const mounted = useRef(true)
  const needsReloadAfterLogin = useRef(false)

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      // Invalidate any in-flight run.
      seq.current += 1
    }
  }, [])

  const run = useCallback(async () => {
    const mine = ++seq.current
    needsReloadAfterLogin.current = false
    setState(prev => (prev.status === 'success' ? prev : { status: 'loading' }))
    try {
      const data = await fetcher()
      if (mounted.current && mine === seq.current) setState({ status: 'success', data })
    } catch (e: unknown) {
      if (mounted.current && mine === seq.current) {
        setState(prev => {
          // A 401 while data is on screen keeps the data: the re-login
          // dialog covers the page and the query reloads after sign-in.
          if (isUnauthorizedError(e) && prev.status === 'success') return prev
          return { status: 'error', error: e instanceof Error ? e.message : 'Unknown error', cause: e }
        })
        if (isUnauthorizedError(e)) needsReloadAfterLogin.current = true
      }
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)

  useEffect(() => subscribeSessionRestored(() => {
    if (needsReloadAfterLogin.current) void run()
  }), [run])

  // A dependency change starts a fresh load (show "loading" rather than
  // the previous record's data).
  useEffect(() => {
    setState({ status: 'loading' })
    void run()
  }, [run])

  const data: T | undefined = state.status === 'success' ? state.data : undefined
  const error: string | undefined = state.status === 'error' ? state.error : undefined
  const errorCause: unknown = state.status === 'error' ? state.cause : undefined
  return { status: state.status, data, error, errorCause, refetch: run }
}

type MutationOptions = {
  /**
   * Called with the thrown error. Return true when the caller handled it
   * (e.g. a stale-write banner) so the hook does not also set `error`.
   */
  onError?: (e: unknown) => boolean | void
}

/** Fire-and-forget mutation hook — returns [mutate, pending, error]. */
export function useMutation<TArgs, TResult = unknown>(
  mutator: (args: TArgs) => Promise<TResult>,
  options: MutationOptions = {},
) {
  const [pending, setPending] = useState(false)
  const [error,   setError]   = useState<string | null>(null)
  const optionsRef = useRef(options)
  optionsRef.current = options

  const mutate = useCallback(async (args: TArgs): Promise<TResult | null> => {
    setPending(true)
    setError(null)
    try {
      const result = await mutator(args)
      return result
    } catch (e: unknown) {
      const handled = optionsRef.current.onError?.(e) === true
      if (!handled) setError(e instanceof Error ? e.message : 'Unknown error')
      return null
    } finally {
      setPending(false)
    }
  }, [mutator])

  const clearError = useCallback(() => setError(null), [])

  return { mutate, pending, error, setError, clearError }
}

/** Debounce a value: returns `value` once it has stopped changing for `delayMs`. */
export function useDebouncedValue<T>(value: T, delayMs = 300): T {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delayMs)
    return () => clearTimeout(t)
  }, [value, delayMs])
  return debounced
}
