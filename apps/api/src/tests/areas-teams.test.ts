import { afterAll, beforeAll, describe, expect, it } from 'bun:test'
import { apiDelete, apiGet, apiPatch, apiPost } from './helpers/client'
import { loginAsAdmin } from './helpers/auth'

describe('areas and teams routes', () => {
  let token: string
  let createdAreaId: number | null = null
  let createdTeamId: number | null = null
  let childAreaId: number | null = null

  beforeAll(async () => {
    token = await loginAsAdmin()
  })

  afterAll(async () => {
    if (createdTeamId) await apiDelete(`/teams/${createdTeamId}`, token)
    if (childAreaId)   await apiDelete(`/areas/${childAreaId}`, token)
    if (createdAreaId) await apiDelete(`/areas/${createdAreaId}`, token)
  })

  it('creates area and team, then lists them', async () => {
    const usersRes = await apiGet('/lookups/users', token)
    expect(usersRes.status).toBe(200)
    const firstUser = (usersRes.body.data as Array<{ id: number }>)?.[0]

    const areaRes = await apiPost('/areas', {
      name: `QA Area ${Date.now()}`,
      description: 'Coverage validation area',
    }, token)
    expect(areaRes.status).toBe(201)
    createdAreaId = Number((areaRes.body.data as { id: number })?.id)
    expect(createdAreaId).toBeGreaterThan(0)

    const teamRes = await apiPost('/teams', {
      name: `QA Team ${Date.now()}`,
      description: 'Coverage validation team',
      leaderId: firstUser?.id,
    }, token)
    expect(teamRes.status).toBe(201)
    createdTeamId = Number((teamRes.body.data as { id: number })?.id)
    expect(createdTeamId).toBeGreaterThan(0)

    const [areasList, teamsList] = await Promise.all([
      apiGet('/areas', token),
      apiGet('/teams', token),
    ])

    expect(areasList.status).toBe(200)
    expect(teamsList.status).toBe(200)

    const areaIds = (areasList.body.data as Array<{ id: number }>).map(a => a.id)
    const teamIds = (teamsList.body.data as Array<{ id: number }>).map(t => t.id)
    expect(areaIds).toContain(createdAreaId)
    expect(teamIds).toContain(createdTeamId)
  })

  it('sets and clears a parent area and a team leader with null', async () => {
    expect(createdAreaId).toBeGreaterThan(0)
    expect(createdTeamId).toBeGreaterThan(0)

    const childRes = await apiPost('/areas', {
      name: `QA Child Area ${Date.now()}`,
      parentId: createdAreaId,
    }, token)
    expect(childRes.status).toBe(201)
    childAreaId = Number((childRes.body.data as { id: number })?.id)
    expect((childRes.body.data as { parentId: number | null }).parentId).toBe(createdAreaId)

    // A parent may not sit under its own child.
    const cycleRes = await apiPatch(`/areas/${createdAreaId}`, { parentId: childAreaId }, token)
    expect(cycleRes.status).toBe(422)

    const clearParent = await apiPatch(`/areas/${childAreaId}`, { parentId: null }, token)
    expect(clearParent.status).toBe(200)
    expect((clearParent.body.data as { parentId: number | null }).parentId).toBeNull()

    const setParent = await apiPatch(`/areas/${childAreaId}`, { parentId: createdAreaId }, token)
    expect(setParent.status).toBe(200)
    expect((setParent.body.data as { parentId: number | null }).parentId).toBe(createdAreaId)

    const clearLeader = await apiPatch(`/teams/${createdTeamId}`, { leaderId: null }, token)
    expect(clearLeader.status).toBe(200)
    const teams = await apiGet('/teams', token)
    const team = (teams.body.data as Array<{ id: number; leaderId: number | null }>).find(t => t.id === createdTeamId)
    expect(team?.leaderId).toBeNull()
  })
})
