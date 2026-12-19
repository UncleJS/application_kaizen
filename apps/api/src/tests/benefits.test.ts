import { afterAll, beforeAll, describe, expect, it } from 'bun:test'
import { apiDelete, apiGet, apiPatch, apiPost, apiPatchVersioned } from './helpers/client'
import { loginAsAdmin } from './helpers/auth'

describe('benefits', () => {
  let token: string
  let itemId: number | null = null
  let benefitId: number | null = null

  beforeAll(async () => {
    token = await loginAsAdmin()
  })

  afterAll(async () => {
    if (benefitId) await apiDelete(`/benefits/${benefitId}`, token)
    if (itemId) await apiDelete(`/items/${itemId}`, token)
  })

  it('creates and updates a benefit', async () => {
    const [usersRes, itemTypesRes, itemStatusesRes, benefitTypesRes] = await Promise.all([
      apiGet('/lookups/users', token),
      apiGet('/lookups/item-types', token),
      apiGet('/lookups/statuses?entityType=item', token),
      apiGet('/lookups/benefit-types', token),
    ])

    const assigneeId = Number((usersRes.body.data as Array<{ id: number }>)?.[0]?.id ?? 0)
    const itemTypeId = Number((itemTypesRes.body.data as Array<{ id: number }>)?.[0]?.id ?? 0)
    const itemStatusId = Number((itemStatusesRes.body.data as Array<{ id: number }>)?.[0]?.id ?? 0)
    const benefitTypeId = Number((benefitTypesRes.body.data as Array<{ id: number }>)?.[0]?.id ?? 0)

    expect(assigneeId).toBeGreaterThan(0)
    expect(itemTypeId).toBeGreaterThan(0)
    expect(itemStatusId).toBeGreaterThan(0)
    expect(benefitTypeId).toBeGreaterThan(0)

    const itemRes = await apiPost('/items', {
      title: `Benefit seed item ${Date.now()}`,
      itemTypeId,
      statusId: itemStatusId,
      assignedTo: assigneeId,
    }, token)
    expect(itemRes.status).toBe(201)
    itemId = Number((itemRes.body.data as { id: number })?.id)

    const createRes = await apiPost('/benefits', {
      itemId,
      benefitTypeId,
      assignedTo: assigneeId,
      description: 'Initial benefit hypothesis',
    }, token)
    expect(createRes.status).toBe(201)
    benefitId = Number((createRes.body.data as { id: number })?.id)
    expect(benefitId).toBeGreaterThan(0)

    const updateRes = await apiPatchVersioned(`/benefits/${benefitId}`, {
      actualValue: '12',
      unit: 'hours/week',
    }, token)
    expect(updateRes.status).toBe(200)
    expect(updateRes.body.success).toBe(true)
  })

  it('rejects non-numeric baseline / target / actual with 422', async () => {
    expect(benefitId).toBeGreaterThan(0)
    const benefit = await apiGet<{ itemId: number; benefitTypeId: number; assignedTo: number }>(`/benefits/${benefitId}`, token)
    const { itemId: parentId, benefitTypeId, assignedTo } = benefit.body.data!

    const createRes = await apiPost('/benefits', {
      itemId: parentId, benefitTypeId, assignedTo, targetValue: 'about 10 hours',
    }, token)
    expect(createRes.status).toBe(422)
    expect(createRes.body.error?.code).toBe('INVALID_NUMBER')
    expect(createRes.body.error?.message).toContain('targetValue')

    for (const field of ['baselineValue', 'targetValue', 'actualValue']) {
      const res = await apiPatchVersioned(`/benefits/${benefitId}`, { [field]: '12 h' }, token)
      expect(res.status).toBe(422)
      expect(res.body.error?.code).toBe('INVALID_NUMBER')
    }

    // Numbers (as numbers or numeric strings) are accepted; '' clears.
    const ok = await apiPatchVersioned<Record<string, unknown>>(`/benefits/${benefitId}`, {
      baselineValue: 20, targetValue: '10.5', actualValue: '',
    }, token)
    expect(ok.status).toBe(200)
    expect(ok.body.data!.baselineValue).toBe('20')
    expect(ok.body.data!.targetValue).toBe('10.5')
    expect(ok.body.data!.actualValue).toBeNull()
  })

  it('keeps the baseline date separate from the actual measurement date', async () => {
    const baseline = await apiPatchVersioned<Record<string, unknown>>(`/benefits/${benefitId}`, {
      baselineValue: '20', baselineDate: '2026-01-05',
    }, token)
    expect(baseline.status).toBe(200)
    expect(String(baseline.body.data!.baselineDate).slice(0, 10)).toBe('2026-01-05')
    expect(baseline.body.data!.measurementDate).toBeNull()

    // Entering the actual later does not overwrite the baseline date.
    const actual = await apiPatchVersioned<Record<string, unknown>>(`/benefits/${benefitId}`, {
      actualValue: '12', measurementDate: '2026-03-10',
    }, token)
    expect(actual.status).toBe(200)
    expect(String(actual.body.data!.baselineDate).slice(0, 10)).toBe('2026-01-05')
    expect(String(actual.body.data!.measurementDate).slice(0, 10)).toBe('2026-03-10')

    const badDate = await apiPatchVersioned(`/benefits/${benefitId}`, { baselineDate: '05/01/2026' }, token)
    expect(badDate.status).toBe(422)
    expect(badDate.body.error?.code).toBe('INVALID_DATE')
  })

  // The edit form sends baseline / target / actual only when they changed, so a record
  // whose values are not touched can still be edited. (Legacy text values cannot be
  // seeded through the API any more, so this checks the "fields not sent stay as they are" half.)
  it('leaves values alone when a PATCH sends only the description', async () => {
    const res = await apiPatchVersioned<Record<string, unknown>>(`/benefits/${benefitId}`, {
      description: 'Description only edit',
    }, token)
    expect(res.status).toBe(200)
    expect(res.body.data!.description).toBe('Description only edit')
    expect(res.body.data!.baselineValue).toBe('20')
    expect(res.body.data!.actualValue).toBe('12')
  })
})
