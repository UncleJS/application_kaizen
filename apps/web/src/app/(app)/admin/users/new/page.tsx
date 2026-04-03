'use client'

import { useState, FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { useQuery } from '@/hooks/use-api'
import { api, unwrapList } from '@/lib/api'
import { PageHeader } from '@/components/shared/page-header'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent } from '@/components/ui/card'
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select'

export default function NewUserPage() {
  const router = useRouter()
  const { data: rolesData } = useQuery(() => api.lookups.roles(), [])
  const roles: Record<string, unknown>[] = unwrapList(rolesData)

  const [firstName, setFirstName] = useState('')
  const [lastName,  setLastName]  = useState('')
  const [email,     setEmail]     = useState('')
  const [password,  setPassword]  = useState('')
  const [roleCode,  setRoleCode]  = useState('')
  const [error,     setError]     = useState<string | null>(null)
  const [pending,   setPending]   = useState(false)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setPending(true)
    try {
      await api.users.create({ firstName, lastName, email, password, roleCode })
      router.push('/admin/users')
    } catch (err: unknown) {
      setError((err as Error).message ?? 'Failed to create user')
    } finally {
      setPending(false)
    }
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
              <Input id="password" type="password" required minLength={8} value={password} onChange={e => setPassword(e.target.value)} />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="role">Role</Label>
              <Select value={roleCode} onValueChange={setRoleCode} required>
                <SelectTrigger id="role">
                  <SelectValue placeholder="Select role…" />
                </SelectTrigger>
                <SelectContent>
                  {roles.map((r: Record<string, unknown>) => (
                    <SelectItem key={String(r.id ?? "")} value={String(r.code ?? "")}>{String(r.label ?? "")}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {error && (
              <p className="text-sm text-destructive bg-destructive/10 rounded px-3 py-2">{error}</p>
            )}

            <div className="flex gap-2 pt-2">
              <Button type="submit" disabled={pending || !roleCode}>
                {pending ? 'Creating…' : 'Create User'}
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
