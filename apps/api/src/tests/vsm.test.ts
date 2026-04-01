import { describe, it, expect, beforeAll } from 'bun:test'
import { apiGet, apiPost, apiPut, apiDelete } from './helpers/client'
import { loginAsAdmin } from './helpers/auth'

type VsmMap = { id: number; name: string; [k: string]: unknown }

describe('vsm', () => {
  let token: string
  let mapId: number

  beforeAll(async () => {
    token = await loginAsAdmin()
  })

  it('GET /vsm — returns list', async () => {
    const { status, body } = await apiGet('/vsm', token)
    expect(status).toBe(200)
    expect(Array.isArray(body.data)).toBe(true)
  })

  it('POST /vsm — creates VSM map', async () => {
    const { status, body } = await apiPost('/vsm', {
      name:        'Test VSM Map',
      description: 'Value stream map created by bun:test',
    }, token)
    expect(status).toBe(201)
    expect(body.success).toBe(true)
    mapId = (body.data as VsmMap).id
    expect(mapId).toBeGreaterThan(0)
  })

  it('GET /vsm/:id — returns VSM map', async () => {
    const { status, body } = await apiGet(`/vsm/${mapId}`, token)
    expect(status).toBe(200)
    expect((body.data as VsmMap).id).toBe(mapId)
  })

  it('PUT /vsm/:id — updates VSM map metadata', async () => {
    const { status, body } = await apiPut(`/vsm/${mapId}`, {
      name: 'Updated VSM Map',
    }, token)
    expect(status).toBe(200)
    expect((body.data as VsmMap).name).toBe('Updated VSM Map')
  })

  it('PUT /vsm/:id/canvas — saves canvas JSON', async () => {
    const canvas = { nodes: [], edges: [], viewport: { x: 0, y: 0, zoom: 1 } }
    const { status, body } = await apiPut(`/vsm/${mapId}/canvas`, { canvas }, token)
    expect(status).toBe(200)
    expect(body.success).toBe(true)
  })

  it('DELETE /vsm/:id — archives VSM map', async () => {
    const { status } = await apiDelete(`/vsm/${mapId}`, token)
    expect(status).toBe(200)
  })

  it('requires auth', async () => {
    const { status } = await apiGet('/vsm')
    expect(status).toBe(401)
  })
})
