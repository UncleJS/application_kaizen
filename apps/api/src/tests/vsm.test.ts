import { describe, it, expect, beforeAll, afterAll } from 'bun:test'
import { apiGet, apiPost, apiPut, apiPatch, apiDelete, apiPatchVersioned, apiPutVersioned } from './helpers/client'
import { loginAsAdmin } from './helpers/auth'
import { getFixtures } from './helpers/fixtures'

type VsmMap = { id: number; name: string; [k: string]: unknown }

describe('vsm', () => {
  let token: string
  let mapId: number | null = null

  beforeAll(async () => {
    token = await loginAsAdmin()
  })

  afterAll(async () => {
    if (mapId) await apiDelete(`/vsm/${mapId}`, token)
  })

  it('GET /vsm — returns list', async () => {
    const { status, body } = await apiGet('/vsm', token)
    expect(status).toBe(200)
    expect(Array.isArray(body.data)).toBe(true)
  })

  it('POST /vsm — creates VSM map', async () => {
    const fx = await getFixtures()
    const states = await apiGet<Array<{ id: number }>>('/lookups/vsm-map-states', token)
    expect(states.status).toBe(200)
    const stateId = Number(states.body.data?.[0]?.id ?? 0)
    expect(stateId).toBeGreaterThan(0)

    const { status, body } = await apiPost('/vsm', {
      name:        'Test VSM Map',
      description: 'Value stream map created by bun:test',
      stateId,
      assignedTo: fx.assignedUserId,
    }, token)
    expect(status).toBe(201)
    expect(body.success).toBe(true)
    mapId = Number((body.data as VsmMap).id)
    expect(mapId).toBeGreaterThan(0)
  })

  it('GET /vsm/:id — returns VSM map', async () => {
    const { status, body } = await apiGet(`/vsm/${mapId}`, token)
    expect(status).toBe(200)
    expect((body.data as VsmMap).id).toBe(mapId!)
  })

  it('PATCH /vsm/:id — updates VSM map metadata', async () => {
    const { status, body } = await apiPatchVersioned(`/vsm/${mapId}`, {
      name: 'Updated VSM Map',
    }, token)
    expect(status).toBe(200)
    expect((body.data as VsmMap).name).toBe('Updated VSM Map')
  })

  it('PUT /vsm/:id/canvas — saves canvas JSON', async () => {
    const { status, body } = await apiPutVersioned(`/vsm/${mapId}/canvas`, { nodes: [], edges: [] }, token, `/vsm/${mapId}`)
    expect(status).toBe(200)
    expect(body.success).toBe(true)
  })

  it('PUT /vsm/:id/canvas — rejects an edge that does not point at a node', async () => {
    const types = await apiGet<Array<{ id: number }>>('/lookups/vsm-node-types', token)
    const nodeTypeId = Number(types.body.data?.[0]?.id ?? 0)
    expect(nodeTypeId).toBeGreaterThan(0)
    const { status, body } = await apiPutVersioned(`/vsm/${mapId}/canvas`, {
      nodes: [{ nodeTypeId, label: 'Process', positionX: 0, positionY: 0 }],
      edges: [{ sourceIndex: 0, targetIndex: 4 }],
    }, token, `/vsm/${mapId}`)
    expect(status).toBe(422)
    expect(body.success).toBe(false)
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
