/// <reference types="bun" />
import { describe, expect, test } from 'bun:test'
import {
  NONE_VALUE, areaPath, areaSubtreeIds, idToSelect, leaderOptions, parentAreaOptions,
  selectToId, toAreaNode, toUserOption, type AreaNode,
} from '../org-tree'

// Tenant 1: Plant › Line A › Cell 1, Plant › Line B, Office. Tenant 2: Depot.
const AREAS: AreaNode[] = [
  { id: 1, name: 'Plant',  parentId: null, tenantId: 1 },
  { id: 2, name: 'Line A', parentId: 1,    tenantId: 1 },
  { id: 3, name: 'Cell 1', parentId: 2,    tenantId: 1 },
  { id: 4, name: 'Line B', parentId: 1,    tenantId: 1 },
  { id: 5, name: 'Office', parentId: null, tenantId: 1 },
  { id: 6, name: 'Depot',  parentId: null, tenantId: 2 },
]

describe('toAreaNode', () => {
  test('normalises API rows', () => {
    expect(toAreaNode({ id: '7', name: 'X', parentId: null, tenantId: '1' }))
      .toEqual({ id: 7, name: 'X', parentId: null, tenantId: 1 })
    expect(toAreaNode({ id: 8, name: 'Y', parentId: 2, tenantId: 1 }).parentId).toBe(2)
    expect(toAreaNode({ id: 9, tenantId: 1 }).parentId).toBeNull()
  })
})

describe('areaSubtreeIds', () => {
  test('includes the area and all descendants', () => {
    expect([...areaSubtreeIds(AREAS, 1)].sort()).toEqual([1, 2, 3, 4])
    expect([...areaSubtreeIds(AREAS, 2)].sort()).toEqual([2, 3])
    expect([...areaSubtreeIds(AREAS, 5)]).toEqual([5])
  })
})

describe('areaPath', () => {
  test('joins ancestor names', () => {
    expect(areaPath(AREAS, 3)).toBe('Plant › Line A › Cell 1')
    expect(areaPath(AREAS, 5)).toBe('Office')
  })

  test('stops at a missing parent and survives a loop', () => {
    expect(areaPath([{ id: 1, name: 'Orphan', parentId: 99, tenantId: 1 }], 1)).toBe('Orphan')
    const loop: AreaNode[] = [
      { id: 1, name: 'A', parentId: 2, tenantId: 1 },
      { id: 2, name: 'B', parentId: 1, tenantId: 1 },
    ]
    expect(areaPath(loop, 1)).toBe('B › A')
  })
})

describe('parentAreaOptions', () => {
  test('new area: every area of the same tenant, sorted by path', () => {
    const ids = parentAreaOptions(AREAS, { tenantId: 1 }).map(a => a.id)
    expect(ids).toEqual([5, 1, 2, 3, 4]) // Office, Plant, Plant › Line A, … › Cell 1, Plant › Line B
  })

  test('editing: excludes the area itself and its sub-areas', () => {
    const ids = parentAreaOptions(AREAS, { tenantId: 1, editingId: 2 }).map(a => a.id)
    expect(ids).not.toContain(2)
    expect(ids).not.toContain(3)
    expect(ids).toContain(1)
    expect(ids).toContain(4)
  })

  test('never offers another tenant\'s areas', () => {
    expect(parentAreaOptions(AREAS, { tenantId: 2 }).map(a => a.id)).toEqual([6])
  })
})

describe('select value conversion', () => {
  test('none maps to null and back', () => {
    expect(selectToId(NONE_VALUE)).toBeNull()
    expect(selectToId('')).toBeNull()
    expect(selectToId('abc')).toBeNull()
    expect(selectToId('0')).toBeNull()
    expect(selectToId('12')).toBe(12)
    expect(idToSelect(null)).toBe(NONE_VALUE)
    expect(idToSelect(undefined)).toBe(NONE_VALUE)
    expect(idToSelect(12)).toBe('12')
    expect(idToSelect('12')).toBe('12')
  })
})

describe('leader options', () => {
  const USERS = [
    toUserOption({ id: 1, firstName: 'Zoe',  lastName: 'Ng',  tenantId: 1, isActive: true }),
    toUserOption({ id: 2, firstName: 'Amir', lastName: 'Ali', tenantId: 1, isActive: true }),
    toUserOption({ id: 3, firstName: 'Old',  lastName: 'Lead', tenantId: 1, isActive: false }),
    toUserOption({ id: 4, firstName: 'Other', lastName: 'T',  tenantId: 2, isActive: true }),
    toUserOption({ id: 5, email: 'noname@example.com', tenantId: 1, isActive: 1 }),
  ]

  test('names fall back to the email', () => {
    expect(USERS[1].name).toBe('Amir Ali')
    expect(USERS[4].name).toBe('noname@example.com')
    expect(USERS[4].isActive).toBe(true)
  })

  test('only active users of the tenant, sorted by name', () => {
    expect(leaderOptions(USERS, { tenantId: 1 }).map(u => u.id)).toEqual([2, 5, 1])
  })

  test('keeps the current leader even when inactive', () => {
    expect(leaderOptions(USERS, { tenantId: 1, currentLeaderId: 3 }).map(u => u.id)).toContain(3)
  })
})
