import { afterAll, beforeAll, describe, expect, it } from 'bun:test'
import { apiDelete, apiGet, apiPost } from './helpers/client'
import { loginAsAdmin } from './helpers/auth'

describe('areas and teams routes', () => {
  let token: string
  let createdAreaId: number | null = null
  let createdTeamId: number | null = null

  beforeAll(async () => {
    token = await loginAsAdmin()
  })

  afterAll(async () => {
    if (createdTeamId) await apiDelete(`/teams/${createdTeamId}`, token)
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
})
