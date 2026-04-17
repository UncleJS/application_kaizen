/**
 * Bun static file server with SPA fallback.
 * Serves apps/web/dist/ as static files.
 * Any request that doesn't match a real file falls back to index.html.
 *
 * Usage:
 *   bun scripts/serve.ts
 *   PORT=14853 bun scripts/serve.ts
 */

import { join } from 'path'

const PORT  = Number(process.env.PORT ?? 14853)
const DIST  = join(import.meta.dir, '..', 'apps', 'web', 'dist')
const INDEX = join(DIST, 'index.html')

Bun.serve({
  port: PORT,
  hostname: '0.0.0.0',
  async fetch(req) {
    const { pathname } = new URL(req.url)

    // Only attempt to serve real files (those with a dot-extension in the path).
    // Routes like /dashboard, /items/123 have no extension → SPA fallback.
    const hasExtension = pathname.includes('.') && !pathname.endsWith('/')
    if (hasExtension) {
      const candidate = Bun.file(join(DIST, pathname))
      if (await candidate.exists()) return new Response(candidate)
    }

    // SPA fallback — return index.html
    return new Response(Bun.file(INDEX))
  },
})

console.log(`Serving ${DIST} on http://0.0.0.0:${PORT}`)
