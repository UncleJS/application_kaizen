import { describe, it, expect } from 'bun:test'

const BASE_URL = process.env.API_URL ?? 'http://localhost:14851'

/**
 * The dev container runs with NODE_ENV=development, so /docs and /openapi.json
 * are open. The production gate (admin Bearer required) is verified by
 * inspection in apps/api/src/index.ts — the onBeforeHandle hook short-circuits
 * non-prod requests and is otherwise the only path to /docs* and /openapi.json.
 *
 * These integration tests verify the dev-mode contract plus the canonical
 * /openapi.json alias that is required by the project standard.
 */
describe('swagger / openapi exposure', () => {
  it('serves Swagger UI at /docs in development', async () => {
    const res = await fetch(`${BASE_URL}/docs`, { redirect: 'follow' })
    expect(res.status).toBe(200)
    const body = await res.text()
    // swagger-ui html or scalar — both reference "swagger" somewhere
    expect(body.toLowerCase()).toContain('swagger')
  })

  it('serves OpenAPI spec at /docs/json', async () => {
    const res = await fetch(`${BASE_URL}/docs/json`)
    expect(res.status).toBe(200)
    const spec = (await res.json()) as { openapi?: string; info?: { title?: string } }
    expect(typeof spec.openapi).toBe('string')
    expect(spec.info?.title).toBe('Kaizen API')
  })

  it('publishes the canonical alias at /openapi.json (per project standard)', async () => {
    // Default fetch follows redirects → we should land on /docs/json content.
    const res = await fetch(`${BASE_URL}/openapi.json`)
    expect(res.status).toBe(200)
    const spec = (await res.json()) as { openapi?: string; info?: { title?: string } }
    expect(typeof spec.openapi).toBe('string')
    expect(spec.info?.title).toBe('Kaizen API')
  })

  it('does NOT follow-up: /openapi.json without auto-follow returns a 302', async () => {
    const res = await fetch(`${BASE_URL}/openapi.json`, { redirect: 'manual' })
    expect(res.status).toBe(302)
    expect(res.headers.get('location')).toBe('/docs/json')
  })
})
