import { useState, FormEvent } from 'react'
import { useMutation, useQuery } from '@/hooks/use-api'
import { api, listAllPublicTenants, listAllUsers, unwrapList, type ApiList } from '@/lib/api'
import { useRequireAuth } from '@/lib/auth-context'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { ArrowLeft } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { NONE_VALUE, leaderOptions, selectToId, toUserOption } from '@/lib/org-tree'

export default function NewTeamPage() {
  const router = useNavigate()
  const user = useRequireAuth()
  const { mutate, pending, error } = useMutation((body: unknown) => api.teams.create(body))

  const tenantsQ = useQuery(
    () => (user.isSuperAdmin ? listAllPublicTenants() : Promise.resolve(null)),
    [user.isSuperAdmin],
  )
  const tenants = unwrapList(tenantsQ.data).map((t: Record<string, unknown>) => ({ id: Number(t.id), name: String(t.name ?? '') }))
  const usersQ = useQuery(() => listAllUsers(), [])
  const [form, setForm] = useState({ name: '', description: '', tenantId: user.tenantId, leaderId: NONE_VALUE })
  const set = (k: string, v: string) => setForm(f => ({ ...f, [k]: v }))
  const leaders = leaderOptions(unwrapList(usersQ.data).map(toUserOption), { tenantId: Number(form.tenantId) })

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    const result = await mutate({
      name:        form.name,
      description: form.description || undefined,
      tenantId:    form.tenantId,
      leaderId:    selectToId(form.leaderId) ?? undefined,
    }) as ApiList
    if (result) router('/admin/teams')
  }

  if (user.isSuperAdmin) {
    if (tenantsQ.status === 'loading' || tenantsQ.status === 'idle') {
      return <div className="text-sm text-foreground">Loading options…</div>
    }
    if (tenantsQ.status === 'error') {
      return <div className="text-sm text-destructive">Could not load tenants: {tenantsQ.error}</div>
    }
    if (tenants.length === 0) {
      return <div className="text-sm text-foreground">No tenants exist yet. Create a tenant first.</div>
    }
  }

  return (
    <div className="max-w-xl space-y-4">
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="icon" onClick={() => router(-1)}>
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <h1 className="text-xl font-semibold">New Team</h1>
      </div>

      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-sm">Team details</CardTitle></CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            {user.isSuperAdmin ? (
              <div className="space-y-1">
                <Label htmlFor="team-tenant" className="text-xs text-foreground">Tenant *</Label>
                <Select
                  value={String(form.tenantId)}
                  onValueChange={v => setForm(f => ({ ...f, tenantId: Number(v), leaderId: NONE_VALUE }))}
                >
                  <SelectTrigger id="team-tenant">
                    <SelectValue placeholder="Select tenant…" />
                  </SelectTrigger>
                  <SelectContent>
                    {tenants.map(t => (
                      <SelectItem key={t.id} value={String(t.id)}>{t.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ) : (
              <div className="space-y-1">
                <p className="text-xs font-medium text-foreground">Tenant</p>
                <p className="text-sm text-muted-foreground py-1">{user.tenantName}</p>
              </div>
            )}
            <div className="space-y-1">
              <Label htmlFor="team-name" className="text-xs text-foreground">Name *</Label>
              <Input id="team-name" required value={form.name} onChange={e => set('name', e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="team-leader" className="text-xs text-foreground">Team leader</Label>
              <Select value={form.leaderId} onValueChange={v => set('leaderId', v)}>
                <SelectTrigger id="team-leader">
                  <SelectValue placeholder="No leader" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE_VALUE}>No leader</SelectItem>
                  {leaders.map(u => (
                    <SelectItem key={u.id} value={String(u.id)}>{u.isActive ? u.name : `${u.name} (inactive)`}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">Optional. Only active users of this tenant can lead a team.</p>
            </div>
            <div className="space-y-1">
              <Label htmlFor="team-description" className="text-xs text-foreground">Description</Label>
              <Textarea id="team-description" rows={3} value={form.description} onChange={e => set('description', e.target.value)} />
            </div>
            {error && <p className="text-sm text-destructive">{error}</p>}
            <div className="flex gap-2 pt-2">
              <Button type="submit" disabled={pending}>{pending ? 'Saving…' : 'Create Team'}</Button>
              <Button type="button" variant="outline" onClick={() => router(-1)}>Cancel</Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
