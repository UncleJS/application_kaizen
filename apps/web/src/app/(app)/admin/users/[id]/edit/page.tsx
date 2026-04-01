'use client'

import { useState, useEffect, FormEvent } from 'react'
import { useRouter, useParams } from 'next/navigation'
import { useQuery } from '@/hooks/use-api'
import { api } from '@/lib/api'
import { PageHeader } from '@/components/shared/page-header'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent } from '@/components/ui/card'
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select'

export default function EditUserPage() {
  const router = useRouter()
  const params = useParams()
  const userId = Number(params.id)

  const { data: userData }  = useQuery(() => api.users.get(userId), [userId])
  const { data: rolesData } = useQuery(() => api.lookups.roles(), [])
  const user: any  = (userData  as any)?.data
  const roles: any[] = (rolesData as any)?.data ?? []

  const [firstName, setFirstName] = useState('')
  const [lastName,  setLastName]  = useState('')
  const [roleCode,  setRoleCode]  = useState('')
  const [isActive,  setIsActive]  = useState(true)
  const [error,     setError]     = useState<string | null>(null)
  const [pending,   setPending]   = useState(false)

  useEffect(() => {
    if (user) {
      setFirstName(user.firstName ?? '')
      setLastName(user.lastName   ?? '')
      setRoleCode(user.roleCode   ?? '')
      setIsActive(user.memberIsActive ?? true)
    }
  }, [user])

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
    } catch (err: any) {
      setError(err?.message ?? 'Failed to update user')
    } finally {
      setPending(false)
    }
  }

  if (!user) {
    return <p className="text-sm text-muted-foreground py-8">Loading…</p>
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
                  {roles.map((r: any) => (
                    <SelectItem key={r.id} value={r.code}>{r.label}</SelectItem>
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
    </div>
  )
}
