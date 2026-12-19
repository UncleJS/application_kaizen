import { useState, useEffect, FormEvent } from 'react'
import { useQuery, useMutation } from '@/hooks/use-api'
import { api, listAllUsers, unwrapList, type ApiList } from '@/lib/api'
import { useRequireAuth } from '@/lib/auth-context'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { ArrowLeft } from 'lucide-react'
import { useNavigate, useParams } from 'react-router-dom'
import { NONE_VALUE, idToSelect, leaderOptions, selectToId, toUserOption } from '@/lib/org-tree'

export default function EditTeamPage() {
  const id = useParams().id
  const router = useNavigate()
  useRequireAuth()
  const { status, data, error: loadError } = useQuery(() => api.teams.list(), [])
  const { mutate, pending, error } = useMutation((body: unknown) => api.teams.update(Number(id), body))

  const usersQ = useQuery(() => listAllUsers(), [])
  const [form, setForm] = useState({ name: '', description: '', leaderId: NONE_VALUE })
  const [tenantName, setTenantName] = useState('')
  const [tenantId, setTenantId] = useState<number | null>(null)
  // The saved leader, so an unchanged choice is not re-sent (a leader who has
  // since been deactivated would otherwise be rejected with INVALID_LEADER).
  const [savedLeader, setSavedLeader] = useState(NONE_VALUE)
  const leaders = tenantId === null
    ? []
    : leaderOptions(unwrapList(usersQ.data).map(toUserOption), { tenantId, currentLeaderId: selectToId(savedLeader) })
  const set = (k: string, v: string) => setForm(f => ({ ...f, [k]: v }))

  useEffect(() => {
    const rows = unwrapList(data)
    const row = rows.find((r: Record<string, unknown>) => String(r.id) === id)
    if (row) {
      setForm({
        name:        String(row.name ?? ''),
        description: String(row.description ?? ''),
        leaderId:    idToSelect(row.leaderId),
      })
      setTenantName(String(row.tenantName ?? ''))
      setTenantId(Number(row.tenantId))
      setSavedLeader(idToSelect(row.leaderId))
    }
  }, [data, id])

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    const body: Record<string, unknown> = { name: form.name, description: form.description }
    if (form.leaderId !== savedLeader) body.leaderId = selectToId(form.leaderId)
    const result = await mutate(body) as ApiList
    if (result) router('/admin/teams')
  }

  const found = unwrapList(data).some((r: Record<string, unknown>) => String(r.id) === id)
  if (status === 'loading' || status === 'idle') {
    return <div className="text-sm text-foreground">Loading…</div>
  }
  if (status === 'error') {
    return <div className="text-sm text-destructive">Could not load: {loadError}</div>
  }
  if (!found) {
    return <div className="text-sm text-foreground">This team was not found. It may have been archived.</div>
  }

  return (
    <div className="max-w-xl space-y-4">
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="icon" onClick={() => router(-1)}>
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <h1 className="text-xl font-semibold">Edit Team</h1>
      </div>

      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-sm">Team details</CardTitle></CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1">
              <p className="text-xs font-medium text-foreground">Tenant</p>
              <p className="text-sm text-muted-foreground py-1">{tenantName}</p>
            </div>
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
              <Button type="submit" disabled={pending}>{pending ? 'Saving…' : 'Save Changes'}</Button>
              <Button type="button" variant="outline" onClick={() => router(-1)}>Cancel</Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
