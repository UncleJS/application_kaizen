/**
 * Rules for the admin "Reset password" form on the user edit page. They
 * mirror PATCH /users/:id/password: the new password needs at least
 * 8 characters, and an admin may reset only users ranked strictly below them
 * (a super admin may reset anyone). Resetting your own password goes through
 * the Profile page instead, because that needs the current password.
 */
import { ROLE_RANK } from './utils'

export const MIN_PASSWORD_LENGTH = 8

/** Error message for the form, or null when it can be sent. */
export function passwordResetError(newPassword: string, confirmPassword: string): string | null {
  if (newPassword.length < MIN_PASSWORD_LENGTH) {
    return `Password must be at least ${MIN_PASSWORD_LENGTH} characters`
  }
  if (newPassword !== confirmPassword) return 'Passwords do not match'
  return null
}

export type ResetAccess =
  | { allowed: true }
  | { allowed: false; reason: 'self' | 'rank' }

/** Whether the signed-in user may reset the target user's password here. */
export function passwordResetAccess(opts: {
  actorId: number
  actorRoleCode: string
  actorIsSuperAdmin: boolean
  targetId: number
  targetRoleCode: string
}): ResetAccess {
  if (opts.actorId === opts.targetId) return { allowed: false, reason: 'self' }
  if (opts.actorIsSuperAdmin) return { allowed: true }
  const actorRank  = ROLE_RANK[opts.actorRoleCode] ?? 0
  const targetRank = ROLE_RANK[opts.targetRoleCode] ?? 0
  return targetRank < actorRank ? { allowed: true } : { allowed: false, reason: 'rank' }
}
