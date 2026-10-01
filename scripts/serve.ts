/**
 * Bun static file server with SPA fallback.
 * Serves apps/web/dist/ as static files.
 * Any request that doesn't match a real file falls back to index.html.
 *
 * Usage:
 *   bun scripts/serve.ts
 *   PORT=14853 bun scripts/serve.ts
 */

import { join, resolve, sep } from 'path'

const PORT  = Number(process.env.PORT ?? 14853)
const DIST  = resolve(join(import.meta.dir, '..', 'apps', 'web', 'dist'))
const INDEX = join(DIST, 'index.html')
const CONNECT_SRC = process.env.CSP_CONNECT_SRC ?? "'self' http://localhost:14851 http://localhost:14854 https://localhost:14857"

function securityHeaders(): Record<string, string> {
  return {
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Content-Security-Policy': [
      "default-src 'self'",
      "script-src 'self'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob:",
      "font-src 'self'",
      `connect-src ${CONNECT_SRC}`,
      "frame-ancestors 'none'",
      "base-uri 'self'",
      "form-action 'self'",
    ].join('; '),
  }
}

/** Resolve a URL path under DIST. Returns null when it would escape the root. */
function safePath(pathname: string): string | null {
  let decoded: string
  try {
    decoded = decodeURIComponent(pathname)
  } catch {
    return null
  }
  if (decoded.includes('\0') || decoded.includes('..')) return null
  const rel = decoded.replace(/^\/+/, '')
  const full = resolve(DIST, rel)
  if (full !== DIST && !full.startsWith(DIST + sep)) return null
  return full
}

const server = Bun.serve({
  port: PORT,
  hostname: '0.0.0.0',
  async fetch(req) {
    const headers = securityHeaders()
    const { pathname } = new URL(req.url)

    const hasExtension = pathname.includes('.') && !pathname.endsWith('/')
    if (hasExtension) {
      const filePath = safePath(pathname)
      if (!filePath) return new Response('Not found', { status: 404, headers })
      const candidate = Bun.file(filePath)
      if (await candidate.exists()) return new Response(candidate, { headers })
    }

    return new Response(Bun.file(INDEX), { headers })
  },
})

console.log(`Serving ${DIST} on http://0.0.0.0:${PORT}`)

process.on('SIGTERM', () => {
  server.stop()
  process.exit(0)
})
