/**
 * Validate a post-login return path from `?next=`. Only same-origin app
 * paths are allowed: must start with "/" but not "//" or "/\" (which
 * browsers treat as protocol-relative URLs), and must not loop back to
 * /login. Anything else falls back to the dashboard.
 */
export function safeNext(raw: string | null | undefined, fallback = '/dashboard'): string {
  if (!raw) return fallback
  if (!raw.startsWith('/') || raw.startsWith('//') || raw.startsWith('/\\')) return fallback
  if (/[\u0000-\u001f]/.test(raw)) return fallback
  if (raw === '/login' || raw.startsWith('/login?') || raw.startsWith('/login/')) return fallback
  return raw
}

/** `/login?next=<current path>` for the given location. */
export function loginPathFor(pathname: string, search = '', hash = ''): string {
  const next = safeNext(pathname + search + hash, '')
  return next ? `/login?next=${encodeURIComponent(next)}` : '/login'
}
