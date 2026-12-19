/// <reference types="bun" />
import { describe, expect, test } from 'bun:test'
import {
  NAV_GROUPS_STORAGE_KEY, parseNavGroupState, readNavGroupState, writeNavGroupState,
} from '../nav-state'

function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial))
  return {
    data,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => { data.set(k, v) },
  }
}

describe('parseNavGroupState', () => {
  test('keeps only boolean entries', () => {
    expect(parseNavGroupState('{"work":true,"admin":false,"x":"yes","y":1}'))
      .toEqual({ work: true, admin: false })
  })

  test('bad or missing values give the default (all closed)', () => {
    expect(parseNavGroupState(null)).toEqual({})
    expect(parseNavGroupState('')).toEqual({})
    expect(parseNavGroupState('not json')).toEqual({})
    expect(parseNavGroupState('[true]')).toEqual({})
    expect(parseNavGroupState('null')).toEqual({})
    expect(parseNavGroupState('true')).toEqual({})
  })
})

describe('read/write', () => {
  test('round-trips through storage under the shared key', () => {
    const s = memoryStorage()
    writeNavGroupState({ improve: true, admin: false }, s)
    expect(s.data.get(NAV_GROUPS_STORAGE_KEY)).toBe('{"improve":true,"admin":false}')
    expect(readNavGroupState(s)).toEqual({ improve: true, admin: false })
  })

  test('nothing stored means every group starts closed', () => {
    expect(readNavGroupState(memoryStorage())).toEqual({})
  })

  test('no storage, or storage that throws, is harmless', () => {
    expect(readNavGroupState(null)).toEqual({})
    expect(() => writeNavGroupState({ a: true }, null)).not.toThrow()
    const broken = {
      getItem: () => { throw new Error('blocked') },
      setItem: () => { throw new Error('quota') },
    }
    expect(readNavGroupState(broken)).toEqual({})
    expect(() => writeNavGroupState({ a: true }, broken)).not.toThrow()
  })
})
