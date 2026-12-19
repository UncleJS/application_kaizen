/// <reference types="bun" />
import { describe, expect, test } from 'bun:test'
import { ROLE_LABELS, roleLabel } from '../roles'

describe('roleLabel', () => {
  test('known codes get their proper labels', () => {
    expect(roleLabel('super_admin')).toBe('Super Admin')
    expect(roleLabel('admin')).toBe('Admin')
    expect(roleLabel('manager')).toBe('Manager')
    expect(roleLabel('contributor')).toBe('Contributor')
    expect(roleLabel('viewer')).toBe('Viewer')
  })

  test('covers every role rank', () => {
    expect(Object.keys(ROLE_LABELS).sort()).toEqual(
      ['admin', 'contributor', 'manager', 'super_admin', 'viewer'],
    )
  })

  test('unknown codes are title-cased, never shown raw', () => {
    expect(roleLabel('quality_lead')).toBe('Quality Lead')
    expect(roleLabel('auditor')).toBe('Auditor')
  })

  test('empty input gives an empty label', () => {
    expect(roleLabel('')).toBe('')
    expect(roleLabel(null)).toBe('')
    expect(roleLabel(undefined)).toBe('')
  })
})
