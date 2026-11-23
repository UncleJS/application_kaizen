import { useState, FormEvent } from 'react'
import { useQuery, useMutation } from '@/hooks/use-api'
import { api, unwrapList, type ApiList } from '@/lib/api'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button }   from '@/components/ui/button'
import { Input }    from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { ArrowLeft } from 'lucide-react'
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select'
import { useNavigate } from 'react-router-dom'
import { Field as SharedField } from '@/components/shared/field'

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <SharedField label={label} className="space-y-1" labelClassName="text-xs text-foreground">{children}</SharedField>
}

export default function NewVsmPage() {
  const router = useNavigate()

  const stateQ = useQuery(() => api.lookups.vsmMapStates(), [])
  const areaQ  = useQuery(() => api.lookups.areas(),        [])
  const userQ  = useQuery(() => api.lookups.users(),        [])
  const stateData = stateQ.data
  const areaData  = areaQ.data
  const userData  = userQ.data
  const lookupQueries  = [stateQ, areaQ, userQ]
  const lookupsLoading = lookupQueries.some(q => q.status === 'loading' || q.status === 'idle')
  const lookupError    = lookupQueries.find(q => q.status === 'error')?.error

  const states = unwrapList(stateData)
  const areas  = unwrapList(areaData )
  const users  = unwrapList(userData )

  const { mutate, pending, error } = useMutation((body: unknown) => api.vsm.create(body))

  const [form, setForm] = useState({
    name:        '',
    description: '',
    stateId:     '',
    assignedTo:  '',
    areaId:      '',
  })

  const set = (key: string, val: string) => setForm(f => ({ ...f, [key]: val }))

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    const body: Record<string, unknown> = { ...form }
    for (const k of ['stateId', 'assignedTo', 'areaId']) {
      if (body[k]) body[k] = Number(body[k])
      else delete body[k]
    }
    if (!body.description) delete body.description
    const result = await mutate(body) as ApiList
    if (result) router('/vsm')
  }

  if (lookupsLoading) {
    return <div className="text-sm text-foreground">Loading options…</div>
  }
  if (lookupError) {
    return <div className="text-sm text-destructive">Could not load form options: {lookupError}</div>
  }

  return (
    <div className="max-w-xl space-y-4">
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="icon" onClick={() => router(-1)}>
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <h1 className="text-xl font-semibold">New Value Stream Map</h1>
      </div>

      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-sm">Map details</CardTitle></CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <Field label="Name *">
              <Input required minLength={3} value={form.name} onChange={e => set('name', e.target.value)} />
            </Field>
            <Field label="Description">
              <Textarea rows={2} value={form.description} onChange={e => set('description', e.target.value)} />
            </Field>
            <div className="grid grid-cols-2 gap-4">
              <Field label="Map State *">
                <Select onValueChange={v => set('stateId', v)}>
                  <SelectTrigger><SelectValue placeholder="Select…" /></SelectTrigger>
                  <SelectContent>
                    {states.map((s: Record<string, unknown>) => <SelectItem key={String(s.id ?? "")} value={String(s.id)}>{String(s.label ?? "")}</SelectItem>)}
                  </SelectContent>
                </Select>
              </Field>
              <Field label="Assigned To *">
                <Select onValueChange={v => set('assignedTo', v)}>
                  <SelectTrigger><SelectValue placeholder="Select…" /></SelectTrigger>
                  <SelectContent>
                    {users.map((u: Record<string, unknown>) => (
                      <SelectItem key={String(u.id ?? "")} value={String(u.id)}>{String(u.firstName ?? "")} {String(u.lastName ?? "")}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field label="Area">
                <Select onValueChange={v => set('areaId', v)}>
                  <SelectTrigger><SelectValue placeholder="Select…" /></SelectTrigger>
                  <SelectContent>
                    {areas.map((a: Record<string, unknown>) => <SelectItem key={String(a.id ?? "")} value={String(a.id)}>{String(a.name ?? "")}</SelectItem>)}
                  </SelectContent>
                </Select>
              </Field>
            </div>
            {error && <p className="text-sm text-destructive">{error}</p>}
            <div className="flex gap-2 pt-2">
              <Button type="submit" disabled={pending || !form.name || !form.stateId || !form.assignedTo}>
                {pending ? 'Creating…' : 'Create Map'}
              </Button>
              <Button type="button" variant="outline" onClick={() => router(-1)}>Cancel</Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
