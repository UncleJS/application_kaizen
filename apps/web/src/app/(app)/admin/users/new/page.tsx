import { useState, FormEvent } from 'react'
import { useQuery } from '@/hooks/use-api'
import { api, listAllTenants, unwrapList } from '@/lib/api'
import { useAuth } from '@/lib/auth-context'
import { PageHeader } from '@/components/shared/page-header'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent } from '@/components/ui/card'
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select'
import { useNavigate } from 'react-router-dom'

export default function NewUserPage() {
  const router   = useNavigate()
  const auth     = useAuth()
  const authUser = auth.status === 'authenticated' ? auth.user : null
  const isSuperAdmin = authUser?.isSuperAdmin ?? false

  const rolesQ   = useQuery(() => api.lookups.roles(), [])
  const tenantsQ = useQuery(() => isSuperAdmin ? listAllTenants() : Promise.resolve(null), [isSuperAdmin])
  const rolesData   = rolesQ.data
  const tenantsData = tenantsQ.data

  const roles:   Record<string, unknown>[] = unwrapList(rolesData)
  const tenants: Record<string, unknown>[] = unwrapList(tenantsData)

  const [firstName,       setFirstName]       = useState('')
  const [lastName,        setLastName]        = useState('')
  const [email,           setEmail]           = useState('')
  const [password,        setPassword]        = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [roleCode,        setRoleCode]        = useState('')
  const [tenantId,        setTenantId]        = useState<string>(
    authUser ? String(authUser.tenantId) : ''
  )
  const [error,   setError]   = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)

    if (password !== confirmPassword) {
      setError('Passwords do not match')
      return
    }

    setPending(true)
    try {
      const body: Record<string, unknown> = { firstName, lastName, email, password, roleCode }
      if (isSuperAdmin && tenantId) body.tenantId = Number(tenantId)
      await api.users.create(body)
      router('/admin/users')
    } catch (err: unknown) {
      setError((err as Error).message ?? 'Failed to create user')
    } finally {
      setPending(false)
    }
  }


  if (rolesQ.status === 'loading' || rolesQ.status === 'idle' || tenantsQ.status === 'loading' || tenantsQ.status === 'idle') {
    return <p className="text-sm text-foreground py-8">Loading options…</p>
  }
  if (rolesQ.status === 'error' || tenantsQ.status === 'error') {
    return <p className="text-sm text-destructive py-8">Could not load form options: {rolesQ.error ?? tenantsQ.error}</p>
  }
  if (roles.length === 0) {
    return <p className="text-sm text-foreground py-8">No roles are defined, so users cannot be created yet.</p>
  }

  return (
    <div className="space-y-6 max-w-lg">
      <PageHeader
        title="Add User"
        description="Create a new user and add them to this workspace"
        breadcrumb={[
          { label: 'Users', href: '/admin/users' },
          { label: 'Add User' },
        ]}
      />

      <Card className="border-border/60">
        <CardContent className="pt-6">
          <form onSubmit={handleSubmit} className="space-y-4">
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
              <Label htmlFor="email">Email</Label>
              <Input id="email" type="email" required value={email} onChange={e => setEmail(e.target.value)} />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="password">Temporary Password</Label>
              <Input
                id="password"
                type="password"
                required
                minLength={8}
                value={password}
                onChange={e => setPassword(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="confirmPassword">Confirm Password</Label>
              <Input
                id="confirmPassword"
                type="password"
                required
                minLength={8}
                value={confirmPassword}
                onChange={e => setConfirmPassword(e.target.value)}
                className={confirmPassword && confirmPassword !== password ? 'border-destructive focus-visible:ring-destructive' : ''}
              />
              {confirmPassword && confirmPassword !== password && (
                <p className="text-xs text-destructive">Passwords do not match</p>
              )}
            </div>

            {isSuperAdmin && (
              <div className="space-y-1.5">
                <Label htmlFor="tenant">Tenant</Label>
                <Select value={tenantId} onValueChange={setTenantId} required>
                  <SelectTrigger id="tenant">
                    <SelectValue placeholder="Select tenant…" />
                  </SelectTrigger>
                  <SelectContent>
                    {tenants.map((t: Record<string, unknown>) => (
                      <SelectItem key={String(t.id ?? '')} value={String(t.id ?? '')}>
                        {String(t.name ?? '')}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="role">Role</Label>
              <Select value={roleCode} onValueChange={setRoleCode} required>
                <SelectTrigger id="role">
                  <SelectValue placeholder="Select role…" />
                </SelectTrigger>
                <SelectContent>
                  {roles.map((r: Record<string, unknown>) => (
                    <SelectItem key={String(r.id ?? '')} value={String(r.code ?? '')}>{String(r.label ?? '')}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {error && (
              <p className="text-sm text-destructive bg-destructive/10 rounded px-3 py-2">{error}</p>
            )}

            <div className="flex gap-2 pt-2">
              <Button
                type="submit"
                disabled={pending || !roleCode || (isSuperAdmin && !tenantId) || (!!confirmPassword && confirmPassword !== password)}
              >
                {pending ? 'Creating…' : 'Create User'}
              </Button>
              <Button type="button" variant="ghost" onClick={() => router(-1)}>
                Cancel
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
