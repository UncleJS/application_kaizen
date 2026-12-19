/// <reference types="bun" />
import { describe, expect, test } from 'bun:test'
import { MIN_PASSWORD_LENGTH, passwordResetAccess, passwordResetError } from '../password-reset'

describe('passwordResetError', () => {
  test('needs at least 8 characters', () => {
    expect(MIN_PASSWORD_LENGTH).toBe(8)
    expect(passwordResetError('short', 'short')).toMatch(/at least 8/)
    expect(passwordResetError('1234567', '1234567')).toMatch(/at least 8/)
  })

  test('both fields must match', () => {
    expect(passwordResetError('longenough', 'longenougH')).toBe('Passwords do not match')
  })

  test('a valid pair passes', () => {
    expect(passwordResetError('12345678', '12345678')).toBeNull()
  })
})

describe('passwordResetAccess', () => {
  const base = { actorId: 1, actorIsSuperAdmin: false, targetId: 2 }

  test('own account goes through the Profile page', () => {
    expect(passwordResetAccess({ ...base, targetId: 1, actorRoleCode: 'admin', targetRoleCode: 'admin' }))
      .toEqual({ allowed: false, reason: 'self' })
  })

  test('an admin may reset only lower-ranked users', () => {
    expect(passwordResetAccess({ ...base, actorRoleCode: 'admin', targetRoleCode: 'manager' }).allowed).toBe(true)
    expect(passwordResetAccess({ ...base, actorRoleCode: 'admin', targetRoleCode: 'admin' }))
      .toEqual({ allowed: false, reason: 'rank' })
    expect(passwordResetAccess({ ...base, actorRoleCode: 'admin', targetRoleCode: 'super_admin' }))
      .toEqual({ allowed: false, reason: 'rank' })
  })

  test('a super admin may reset anyone else', () => {
    expect(passwordResetAccess({
      ...base, actorIsSuperAdmin: true, actorRoleCode: 'super_admin', targetRoleCode: 'super_admin',
    }).allowed).toBe(true)
  })
})
