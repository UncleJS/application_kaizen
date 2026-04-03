'use client'

import { useState, useEffect, FormEvent } from 'react'
import { useRouter, useParams } from 'next/navigation'
import { useQuery } from '@/hooks/use-api'
import { useAuth } from '@/lib/auth-context'
import { api, unwrapList, type ApiList, unwrapRecord} from '@/lib/api'
import { PageHeader } from '@/components/shared/page-header'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select'
import { Building2, Plus, X } from 'lucide-react'

export default function EditUserPage() {
  const router = useRouter()
  const params = useParams()
  const userId = Number(params?.id)
  const auth = useAuth()
  const authUser = auth.status === 'authenticated' ? auth.user : null
  const isSuperAdmin = authUser?.isSuperAdmin === true

  const { data: userData }    = useQuery(() => api.users.get(userId), [userId])
  const { data: rolesData }   = useQuery(() => api.lookups.roles(), [])
  const user = unwrapRecord(userData)
  const roles: Record<string, unknown>[]          = unwrapList(rolesData)

  // Tenant membership state (super-admin only)
  const { data: allTenantsData } = useQuery(
    () => isSuperAdmin ? api.tenants.list() : Promise.resolve({ success: true as const, data: [] }),
    [isSuperAdmin]
  )
  const allTenants: Record<string, unknown>[] = unwrapList(allTenantsData)

  const [memberTenants, setMemberTenants]     = useState<Record<string, unknown>[]>([])
  const [tenantsLoading, setTenantsLoading]   = useState(false)
  const [addTenantId,  setAddTenantId]        = useState<string>('')
  const [addRoleCode,  setAddRoleCode]        = useState<string>('viewer')
  const [tenantError,  setTenantError]        = useState<string | null>(null)
  const [tenantPending, setTenantPending]     = useState(false)

  // Profile form state
  const [firstName, setFirstName] = useState('')
  const [lastName,  setLastName]  = useState('')
  const [roleCode,  setRoleCode]  = useState('')
  const [isActive,  setIsActive]  = useState(true)
  const [error,     setError]     = useState<string | null>(null)
  const [pending,   setPending]   = useState(false)

  useEffect(() => {
    if (user) {
      setFirstName(String(user.firstName ?? ''))
      setLastName(String(user.lastName   ?? ''))
      setRoleCode(String(user.roleCode   ?? ''))
      setIsActive((user.memberIsActive as boolean) ?? true)
    }
  }, [user])

  // Load tenant memberships for super-admin
  function loadMemberTenants() {
    if (!isSuperAdmin) return
    setTenantsLoading(true)
    api.users.tenants(userId)
      .then((res: ApiList) => setMemberTenants(res?.data ?? []))
      .catch(() => setMemberTenants([]))
      .finally(() => setTenantsLoading(false))
  }

  useEffect(() => {
    if (isSuperAdmin && userId) loadMemberTenants()
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isSuperAdmin, userId])

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setPending(true)
    try {
      await Promise.all([
        api.users.update(userId, { firstName, lastName, isActive }),
        api.users.updateRole(userId, roleCode),
      ])
      router.push('/admin/users')
    } catch (err: unknown) {
      setError((err as Error).message ?? 'Failed to update user')
    } finally {
      setPending(false)
    }
  }

  async function handleAddTenant() {
    if (!addTenantId) return
    setTenantError(null)
    setTenantPending(true)
    try {
      await api.users.addTenant(userId, Number(addTenantId), addRoleCode)
      setAddTenantId('')
      loadMemberTenants()
    } catch (err: unknown) {
      setTenantError((err as Error).message ?? 'Failed to add tenant')
    } finally {
      setTenantPending(false)
    }
  }

  async function handleRemoveTenant(tenantId: number, tenantName: string) {
    if (!confirm(`Remove user from "${tenantName}"?`)) return
    setTenantError(null)
    try {
      await api.users.removeTenant(userId, tenantId)
      loadMemberTenants()
    } catch (err: unknown) {
      setTenantError((err as Error).message ?? 'Failed to remove tenant')
    }
  }

  // Tenants not yet assigned to this user
  const assignableTenants = allTenants.filter(
    (t: Record<string, unknown>) => !memberTenants.some((m: Record<string, unknown>) => m.tenantId === t.id)
  )

  if (!user) {
    return <p className="text-sm text-foreground py-8">Loading…</p>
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

      {/* ── Profile form ── */}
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
              <Label htmlFor="role">Role</Label>
              <Select value={roleCode} onValueChange={setRoleCode}>
                <SelectTrigger id="role">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {roles.map((r: Record<string, unknown>) => (
                    <SelectItem key={String(r.id ?? "")} value={String(r.code ?? "")}>{String(r.label ?? "")}</SelectItem>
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
              <Button type="button" variant="ghost" onClick={() => router.back()}>
                Cancel
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* ── Tenant memberships (super-admin only) ── */}
      {isSuperAdmin && (
        <Card className="border-border/60">
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <Building2 className="h-4 w-4 text-foreground" />
              Tenant Memberships
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">

            {/* Current memberships */}
            {tenantsLoading ? (
              <p className="text-sm text-foreground">Loading…</p>
            ) : memberTenants.length === 0 ? (
              <p className="text-sm text-foreground">Not a member of any tenant.</p>
            ) : (
              <div className="space-y-1.5">
                {memberTenants.map((m: Record<string, unknown>) => (
                  <div
                    key={String(m.tenantId ?? "")}
                    className="flex items-center justify-between rounded-md border border-border/60 bg-muted/20 px-3 py-2"
                  >
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium">{String(m.tenantName ?? "")}</span>
                      <span className="text-[11px] text-foreground border border-border/50 rounded px-1.5 py-0.5 leading-none">
                        {String(m.roleCode ?? '').replace('_', ' ')}
                      </span>
                      {!m.isActive && (
                        <span className="text-[11px] text-destructive border border-destructive/40 rounded px-1.5 py-0.5 leading-none">
                          inactive
                        </span>
                      )}
                    </div>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 text-foreground hover:text-destructive"
                      onClick={() => handleRemoveTenant(m.tenantId as number, m.tenantName as string)}
                    >
                      <X className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                ))}
              </div>
            )}

            {/* Add to tenant */}
            {assignableTenants.length > 0 && (
              <div className="flex gap-2 pt-1">
                <Select value={addTenantId} onValueChange={setAddTenantId}>
                  <SelectTrigger className="flex-1">
                    <SelectValue placeholder="Add to tenant…" />
                  </SelectTrigger>
                  <SelectContent>
                    {assignableTenants.map((t: Record<string, unknown>) => (
                      <SelectItem key={String(t.id ?? "")} value={String(t.id)}>{String(t.name ?? "")}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <Select value={addRoleCode} onValueChange={setAddRoleCode}>
                  <SelectTrigger className="w-36">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {roles.map((r: Record<string, unknown>) => (
                      <SelectItem key={String(r.id ?? "")} value={String(r.code ?? "")}>{String(r.label ?? "")}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <Button
                  type="button"
                  size="icon"
                  disabled={!addTenantId || tenantPending}
                  onClick={handleAddTenant}
                  className="shrink-0"
                >
                  <Plus className="h-4 w-4" />
                </Button>
              </div>
            )}

            {tenantError && (
              <p className="text-sm text-destructive bg-destructive/10 rounded px-3 py-2">{tenantError}</p>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  )
}
