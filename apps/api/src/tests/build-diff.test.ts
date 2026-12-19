import { describe, it, expect } from 'bun:test'
import { buildDiff } from '../lib/audit'

describe('buildDiff', () => {
  it('returns only changed fields', () => {
    const before = { a: 1, b: 'x', c: null }
    const after = { a: 2, b: 'x', c: 'now-set', d: undefined }

    const diff = buildDiff(before, after)

    expect(diff).toEqual({
      a: [1, 2],
      c: [null, 'now-set'],
    })
  })

  it('coerces missing before values to null', () => {
    const before = { exists: 'yes' }
    const after = { exists: 'yes', added: 42 }

    const diff = buildDiff(before, after)
    expect(diff).toEqual({ added: [null, 42] })
  })

  it('does not log an unchanged date as a change (Date objects compare by value)', () => {
    const before = { dueDate: new Date('2026-06-15T12:00:00.000Z'), title: 'Same' }
    const after = { dueDate: new Date('2026-06-15T12:00:00.000Z'), title: 'Same' }

    expect(buildDiff(before, after)).toEqual({})
  })

  it('treats a Date and an ISO string for the same instant as equal', () => {
    const before = { dueDate: new Date('2026-06-15T12:00:00.000Z') }
    const after = { dueDate: '2026-06-15T12:00:00.000Z' }

    expect(buildDiff(before, after)).toEqual({})
  })

  it('records a real date change as ISO strings', () => {
    const before = { dueDate: new Date('2026-06-15T12:00:00.000Z') }
    const after = { dueDate: new Date('2026-06-16T12:00:00.000Z') }

    expect(buildDiff(before, after)).toEqual({
      dueDate: ['2026-06-15T12:00:00.000Z', '2026-06-16T12:00:00.000Z'],
    })
  })

  it('records setting and clearing a date', () => {
    const set = buildDiff({ dueDate: null }, { dueDate: new Date('2026-06-15T12:00:00.000Z') })
    expect(set).toEqual({ dueDate: [null, '2026-06-15T12:00:00.000Z'] })

    const cleared = buildDiff({ dueDate: new Date('2026-06-15T12:00:00.000Z') }, { dueDate: null })
    expect(cleared).toEqual({ dueDate: ['2026-06-15T12:00:00.000Z', null] })
  })

  it('treats an empty string and null as the same empty value', () => {
    expect(buildDiff({ description: null }, { description: '' })).toEqual({})
    expect(buildDiff({ description: 'text' }, { description: '' })).toEqual({ description: ['text', null] })
  })
})
