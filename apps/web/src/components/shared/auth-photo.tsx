import { useEffect, useState } from 'react'

export function AuthPhoto({ photoUrl }: { photoUrl: string }) {
  const [src, setSrc] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)

  useEffect(() => {
    let objectUrl: string | null = null
    let cancelled = false
    const base = import.meta.env.VITE_API_URL ?? 'http://localhost:14851'
    const url = `${base}${photoUrl}`
    fetch(url, { credentials: 'include' })
      .then(async (res) => {
        if (!res.ok) throw new Error('Failed to load photo')
        const blob = await res.blob()
        objectUrl = URL.createObjectURL(blob)
        if (!cancelled) setSrc(objectUrl)
      })
      .catch((e: unknown) => {
        if (!cancelled) setErr(e instanceof Error ? e.message : 'Failed to load photo')
      })
    return () => {
      cancelled = true
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [photoUrl])

  if (err) return <p className="text-sm text-destructive">{err}</p>
  if (!src) return <p className="text-xs text-foreground">Loading photo…</p>
  return <img src={src} alt="" className="mt-2 max-h-40 rounded border border-border" />
}
