import { useState, useEffect, useMemo, FormEvent } from 'react'
import { useQuery } from '@/hooks/use-api'
import { useAuth } from '@/lib/auth-context'
import { api, listAllTenants, unwrapList, unwrapRecord } from '@/lib/api'
import { PageHeader } from '@/components/shared/page-header'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { MIN_PASSWORD_LENGTH, passwordResetAccess, passwordResetError } from '@/lib/password-reset'

export default function EditUserPage() {
  const router = useNavigate()
  const params = useParams()
  const userId = Number(params?.id)
  const auth = useAuth()
  const authUser = auth.status === 'authenticated' ? auth.user : null
  const isSuperAdmin = authUser?.isSuperAdmin === true

  const userQ    = useQuery(() => api.users.get(userId), [userId])
  const rolesQ   = useQuery(() => api.lookups.roles(), [])
  const tenantsQ = useQuery(() => isSuperAdmin ? listAllTenants() : Promise.resolve(null), [isSuperAdmin])
  const userData    = userQ.data
  const rolesData   = rolesQ.data
  const tenantsData = tenantsQ.data

  const user    = useMemo(() => (userData ? unwrapRecord(userData) : {}), [userData])
  const roles: Record<string, unknown>[]   = unwrapList(rolesData)
  const tenants: Record<string, unknown>[] = unwrapList(tenantsData)

  const [firstName,      setFirstName]      = useState('')
  const [lastName,       setLastName]        = useState('')
  const [roleCode,       setRoleCode]        = useState('')
  const [isActive,       setIsActive]        = useState(true)
  const [tenantId,       setTenantId]        = useState<number | null>(null)
  const [originalTenant, setOriginalTenant]  = useState<{ id: number; name: string } | null>(null)
  const [error,          setError]           = useState<string | null>(null)
  const [pending,        setPending]         = useState(false)
  const [originalRole,   setOriginalRole]    = useState('')

  const [resetPassword,  setResetPassword]   = useState('')
  const [resetConfirm,   setResetConfirm]    = useState('')
  const [resetError,     setResetError]      = useState<string | null>(null)
  const [resetDone,      setResetDone]       = useState(false)
  const [resetPending,   setResetPending]    = useState(false)

  async function handleResetSubmit(e: FormEvent) {
    e.preventDefault()
    setResetError(null)
    setResetDone(false)
    const problem = passwordResetError(resetPassword, resetConfirm)
    if (problem) {
      setResetError(problem)
      return
    }
    if (!window.confirm('Reset this user\'s password? They will be signed out everywhere and must sign in with the new password.')) return
    setResetPending(true)
    try {
      await api.users.changePassword(userId, undefined, resetPassword)
      setResetPassword('')
      setResetConfirm('')
      setResetDone(true)
    } catch (err: unknown) {
      setResetError(err instanceof Error ? err.message : 'Failed to reset password')
    } finally {
      setResetPending(false)
    }
  }

  useEffect(() => {
    if (userQ.status === 'success' && Object.keys(user).length > 0) {
      setOriginalRole(String(user.roleCode ?? ''))
      setFirstName(String(user.firstName ?? ''))
      setLastName(String(user.lastName   ?? ''))
      setRoleCode(String(user.roleCode   ?? ''))
      setIsActive((user.isActive as boolean) ?? true)
      if (user.tenantId) {
        const tid = Number(user.tenantId)
        setTenantId(tid)
        setOriginalTenant({ id: tid, name: String(user.tenantName ?? '') })
      }
    }
  }, [user, userQ.status])

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)

    // Confirm tenant reassignment (data stays in old tenant)
    const tenantChanged = isSuperAdmin && tenantId !== null && originalTenant && tenantId !== originalTenant.id
    if (tenantChanged) {
      const newTenantName = tenants.find(t => Number(t.id) === tenantId)?.name ?? tenantId
      const confirmed = window.confirm(
        `You are moving this user from "${originalTenant.name}" to "${newTenantName}".\n\n` +
        `⚠️ Their existing data (items, actions, events, etc.) will remain in "${originalTenant.name}".\n\n` +
        `Continue?`,
      )
      if (!confirmed) return
    }

    // Run the calls one after another and stop at the first failure, so the
    // message says exactly which part was saved and which was not.
    const steps: Array<{ name: string; run: () => Promise<unknown> }> = [
      { name: 'name and access', run: () => api.users.update(userId, { firstName, lastName, isActive }) },
    ]
    if (roleCode && roleCode !== originalRole) {
      steps.push({ name: 'role', run: () => api.users.updateRole(userId, roleCode) })
    }
    if (tenantChanged && tenantId !== null) {
      steps.push({ name: 'tenant', run: () => api.users.assignTenant(userId, tenantId) })
    }

    setPending(true)
    const done: string[] = []
    try {
      for (const step of steps) {
        try {
          await step.run()
        } catch (err: unknown) {
          const msg = err instanceof Error ? err.message : 'Unknown error'
          const saved = done.length > 0 ? ` Already saved: ${done.join(', ')}.` : ' Nothing was saved.'
          const skipped = steps.slice(steps.indexOf(step) + 1).map(s => s.name)
          const notTried = skipped.length > 0 ? ` Not attempted: ${skipped.join(', ')}.` : ''
          setError(`Could not update ${step.name}: ${msg}.${saved}${notTried}`)
          if (done.includes('role')) setOriginalRole(roleCode)
          return
        }
        done.push(step.name)
      }
      router('/admin/users')
    } finally {
      setPending(false)
    }
  }

  if (userQ.status === 'loading' || userQ.status === 'idle' || rolesQ.status === 'loading' || rolesQ.status === 'idle') {
    return <p className="text-sm text-foreground py-8">Loading…</p>
  }
  if (userQ.status === 'error') {
    return <p className="text-sm text-destructive py-8">Could not load user: {userQ.error}</p>
  }
  if (rolesQ.status === 'error') {
    return <p className="text-sm text-destructive py-8">Could not load roles: {rolesQ.error}</p>
  }
  if (roles.length === 0) {
    return <p className="text-sm text-foreground py-8">No roles are defined, so this user cannot be edited.</p>
  }

  return (
    <div className="space-y-6 max-w-lg">
      <PageHeader
        title="Edit User"
        description={`${user.firstName} ${user.lastName} · ${user.email}`}
        breadcrumb={[
          { label: 'Users', href: '/admin/users' },
          { label: 'Edit' },
        ]}
      />

      <Card className="border-border/60">
        <CardContent className="pt-6">
          <form onSubmit={handleSubmit} className="space-y-4">

            {/* Tenant assignment — super-admin only */}
            {isSuperAdmin && (
              <div className="space-y-1.5">
                <Label htmlFor="tenant">Tenant</Label>
                {tenantsQ.status === 'error' ? (
                  <p className="text-sm text-destructive py-1">Could not load tenants: {tenantsQ.error}</p>
                ) : tenants.length > 0 ? (
                  <Select
                    value={tenantId !== null ? String(tenantId) : ''}
                    onValueChange={v => setTenantId(Number(v))}
                  >
                    <SelectTrigger id="tenant">
                      <SelectValue placeholder="Select tenant…" />
                    </SelectTrigger>
                    <SelectContent>
                      {tenants
                        .filter((t: Record<string, unknown>) => !t.archivedAt)
                        .map((t: Record<string, unknown>) => (
                          <SelectItem key={String(t.id ?? '')} value={String(t.id ?? '')}>
                            {String(t.name ?? '')}
                          </SelectItem>
                        ))}
                    </SelectContent>
                  </Select>
                ) : (
                  <p className="text-sm text-muted-foreground py-1">
                    {String(user.tenantName ?? '—')}
                  </p>
                )}
                {originalTenant && tenantId !== null && tenantId !== originalTenant.id && (
                  <p className="text-xs text-amber-700 dark:text-amber-400">
                    ⚠️ Existing data remains in "{originalTenant.name}" after reassignment.
                  </p>
                )}
              </div>
            )}

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="firstName">First Name</Label>
                <Input id="firstName" required value={firstName} onChange={e => setFirstName(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="lastName">Last Name</Label>
                <Input id="lastName" required value={lastName} onChange={e => setLastName(e.target.value)} />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="role">Role</Label>
              <Select value={roleCode} onValueChange={setRoleCode}>
                <SelectTrigger id="role">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {roles.map((r: Record<string, unknown>) => (
                    <SelectItem key={String(r.id ?? '')} value={String(r.code ?? '')}>{String(r.label ?? '')}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="active">Access</Label>
              <Select value={String(isActive)} onValueChange={v => setIsActive(v === 'true')}>
                <SelectTrigger id="active">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="true">Active</SelectItem>
                  <SelectItem value="false">Suspended</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {error && (
              <p className="text-sm text-destructive bg-destructive/10 rounded px-3 py-2">{error}</p>
            )}

            <div className="flex gap-2 pt-2">
              <Button type="submit" disabled={pending}>
                {pending ? 'Saving…' : 'Save Changes'}
              </Button>
              <Button type="button" variant="ghost" onClick={() => router(-1)}>
                Cancel
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {authUser && (() => {
        const access = passwordResetAccess({
          actorId:           authUser.sub,
          actorRoleCode:     authUser.roleCode,
          actorIsSuperAdmin: isSuperAdmin,
          targetId:          userId,
          targetRoleCode:    originalRole,
        })
        return (
          <Card className="border-border/60">
            <CardHeader className="pb-2">
              <CardTitle className="text-base">Reset password</CardTitle>
            </CardHeader>
            <CardContent>
              {!access.allowed && access.reason === 'self' && (
                <p className="text-sm text-muted-foreground">
                  To change your own password, use your <Link to="/profile" className="underline">Profile</Link> page.
                </p>
              )}
              {!access.allowed && access.reason === 'rank' && (
                <p className="text-sm text-muted-foreground">
                  Only a super admin can reset the password of a user at or above your role.
                </p>
              )}
              {access.allowed && (
                <form onSubmit={handleResetSubmit} className="space-y-4">
                  <p className="text-sm text-muted-foreground">
                    Set a new password for this user, then give it to them securely.
                    Saving signs them out of every session; they must sign in again with the new password.
                  </p>
                  <div className="space-y-1.5">
                    <Label htmlFor="resetPassword">New Password</Label>
                    <Input
                      id="resetPassword" type="password" autoComplete="new-password" required
                      minLength={MIN_PASSWORD_LENGTH}
                      value={resetPassword} onChange={e => setResetPassword(e.target.value)}
                    />
                    <p className="text-xs text-muted-foreground">At least {MIN_PASSWORD_LENGTH} characters.</p>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="resetConfirm">Confirm New Password</Label>
                    <Input
                      id="resetConfirm" type="password" autoComplete="new-password" required
                      value={resetConfirm} onChange={e => setResetConfirm(e.target.value)}
                    />
                  </div>
                  {resetError && (
                    <p className="text-sm text-destructive bg-destructive/10 rounded px-3 py-2">{resetError}</p>
                  )}
                  {resetDone && (
                    <p className="text-sm text-green-700 dark:text-green-400 bg-green-500/10 rounded px-3 py-2">
                      Password reset. The user has been signed out.
                    </p>
                  )}
                  <Button type="submit" variant="outline" disabled={resetPending}>
                    {resetPending ? 'Resetting…' : 'Reset Password'}
                  </Button>
                </form>
              )}
            </CardContent>
          </Card>
        )
      })()}
    </div>
  )
}
