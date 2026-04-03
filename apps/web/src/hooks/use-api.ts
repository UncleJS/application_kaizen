'use client'

import { useState, useEffect, useCallback } from 'react'

type State<T> =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'success'; data: T }
  | { status: 'error'; error: string }

/** Simple fetch hook — re-runs when deps change. */
export function useQuery<T>(
  fetcher: () => Promise<T>,
  deps: unknown[] = [],
) {
  const [state, setState] = useState<State<T>>({ status: 'idle' })

  const run = useCallback(async () => {
    setState({ status: 'loading' })
    try {
      const data = await fetcher()
      setState({ status: 'success', data })
    } catch (e: unknown) {
      setState({ status: 'error', error: e instanceof Error ? e.message : 'Unknown error' })
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)

  useEffect(() => { run() }, [run])

  const data: T | undefined = state.status === 'success' ? state.data : undefined
  const error: string | undefined = state.status === 'error' ? state.error : undefined
  return { status: state.status, data, error, refetch: run }
}

/** Fire-and-forget mutation hook — returns [mutate, pending, error]. */
export function useMutation<TArgs, TResult = unknown>(
  mutator: (args: TArgs) => Promise<TResult>,
) {
  const [pending, setPending] = useState(false)
  const [error,   setError]   = useState<string | null>(null)

  const mutate = useCallback(async (args: TArgs): Promise<TResult | null> => {
    setPending(true)
    setError(null)
    try {
      const result = await mutator(args)
      return result
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Unknown error')
      return null
    } finally {
      setPending(false)
    }
  }, [mutator])

  return { mutate, pending, error }
}
