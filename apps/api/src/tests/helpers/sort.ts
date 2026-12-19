import { expect } from 'bun:test'
import { apiGet } from './client'

type Row = Record<string, unknown>

// Every sort key answers 200 and an unknown key is a 422 validation error.
export async function expectSortKeys(path: string, keys: string[], token: string): Promise<void> {
  for (const key of keys) {
    for (const order of ['asc', 'desc']) {
      expect((await apiGet(`${path}?sort=${key}&order=${order}`, token)).status).toBe(200)
    }
  }
  expect((await apiGet(`${path}?sort=password`, token)).status).toBe(422)
  expect((await apiGet(`${path}?sort=${keys[0]}&order=sideways`, token)).status).toBe(422)
}

// The returned page is ordered by `field` (nulls ignored) in the requested direction.
export async function expectOrdered(path: string, key: string, field: string, token: string): Promise<void> {
  for (const order of ['asc', 'desc'] as const) {
    const { status, body } = await apiGet<Row[]>(`${path}?sort=${key}&order=${order}&pageSize=50`, token)
    expect(status).toBe(200)
    const values = (body.data ?? []).map((r) => r[field]).filter((v) => v != null) as Array<string | number>
    const expected = [...values].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
    if (order === 'desc') expected.reverse()
    expect(values).toEqual(expected)
  }
}
