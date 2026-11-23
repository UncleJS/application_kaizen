import { useEffect, useState } from 'react'
import { apiUploadUrl } from '@/lib/api-base'

export function AuthPhoto({ photoUrl }: { photoUrl: string }) {
  const [src, setSrc] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)

  useEffect(() => {
    let objectUrl: string | null = null
    let cancelled = false
    const controller = new AbortController()
    const url = apiUploadUrl(photoUrl)
    if (!url) {
      setSrc(null)
      setErr('Failed to load photo')
      return
    }
    setErr(null)
    setSrc(null)
    fetch(url, { credentials: 'include', signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) throw new Error('Failed to load photo')
        const blob = await res.blob()
        // The effect may have been cleaned up while the body was loading:
        // never create an object URL nobody will revoke.
        if (cancelled) return
        objectUrl = URL.createObjectURL(blob)
        setSrc(objectUrl)
      })
      .catch((e: unknown) => {
        if (!cancelled) setErr(e instanceof Error ? e.message : 'Failed to load photo')
      })
    return () => {
      cancelled = true
      controller.abort()
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [photoUrl])

  if (err) return <p className="text-sm text-destructive">{err}</p>
  if (!src) return <p className="text-xs text-foreground">Loading photo…</p>
  return <img src={src} alt="" className="mt-2 max-h-40 rounded border border-border" />
}
