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
})
