/**
 * Where the browser reaches the API.
 *
 * VITE_API_URL is either an absolute URL (dev: http://localhost:14851) or a
 * same-origin path (production: /api, served by Caddy). A path keeps the app
 * working at any host address (localhost, a LAN IP, the hostname), because the
 * browser resolves it against the page's own origin.
 */
export const DEFAULT_API_URL = 'http://localhost:14851'

/** The configured base, without a trailing slash. Prefix it to API paths. */
export const API_BASE = (import.meta.env.VITE_API_URL ?? DEFAULT_API_URL).replace(/\/+$/, '')

function pageOrigin(): string {
  return typeof window !== 'undefined' ? window.location.origin : 'http://localhost'
}

/** The API base as an absolute URL (no trailing slash), resolved against the page origin. */
export function absoluteApiBase(base: string = API_BASE, origin: string = pageOrigin()): string {
  return new URL(base.replace(/\/+$/, '') + '/', origin).toString().replace(/\/+$/, '')
}

/**
 * Turn a stored upload path (`/uploads/<tenant>/<file>`, as the API returns it)
 * into a URL on the API. Returns null for anything outside the API's /uploads/
 * tree, so a stored value can never point the browser at another host.
 */
export function apiUploadUrl(photoUrl: string, base: string = API_BASE, origin: string = pageOrigin()): string | null {
  try {
    const apiBase = new URL(absoluteApiBase(base, origin) + '/')
    const uploadsRoot = new URL('uploads/', apiBase)
    // The API returns a root-relative path ("/uploads/..."), which is relative
    // to the API, not to the page: drop the leading slash so it lands under
    // the base path (e.g. /api/uploads/... behind Caddy).
    const target = photoUrl.startsWith('/') && !photoUrl.startsWith('//')
      ? new URL(photoUrl.slice(1), apiBase)
      : new URL(photoUrl, apiBase)
    if (target.origin !== uploadsRoot.origin || !target.pathname.startsWith(uploadsRoot.pathname)) return null
    return target.toString()
  } catch {
    return null
  }
}
