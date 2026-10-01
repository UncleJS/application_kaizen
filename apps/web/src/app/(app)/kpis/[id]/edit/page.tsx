import { useState, useEffect, FormEvent } from 'react'
import { useQuery, useMutation } from '@/hooks/use-api'
import { api, unwrapList, type ApiList, unwrapRecord} from '@/lib/api'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button }   from '@/components/ui/button'
import { Input }    from '@/components/ui/input'
import { Label }    from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { ArrowLeft } from 'lucide-react'
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select'
import { useNavigate, useParams } from 'react-router-dom'
import { useAuth } from '@/lib/auth-context'
import { hasRole } from '@/lib/utils'
import { ArchiveButton } from '@/components/shared/archive-button'

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1">
      <Label className="text-xs text-foreground">{label}</Label>
      {children}
    </div>
  )
}

export default function EditKpiPage() {
  const id = useParams().id
  const router = useNavigate()
  const auth = useAuth()
  const authUser = auth.status === 'authenticated' ? auth.user : null
  const canArchive = authUser ? hasRole(authUser.roleCode, 'manager') : false

  const { data } = useQuery(() => api.kpis.get(Number(id)), [id])

  const { data: areaData } = useQuery(() => api.lookups.areas(), [])
  const { data: teamData } = useQuery(() => api.lookups.teams(), [])
  const { data: userData } = useQuery(() => api.lookups.users(), [])

  const areas = unwrapList(areaData)
  const teams = unwrapList(teamData)
  const users = unwrapList(userData)

  const { mutate, pending, error } = useMutation((body: unknown) => api.kpis.update(Number(id), body))

  const [form, setForm] = useState({
    name:          '',
    description:   '',
    unit:          '',
    assignedTo:    '',
    areaId:        '',
    teamId:        '',
    targetValue:   '',
    baselineValue: '',
    direction:     '',
  })

  useEffect(() => {
    const row = unwrapRecord(data)
    if (!row) return
    setForm({
      name:  String(row.name ?? ''),
      description:  String(row.description ?? ''),
      unit:  String(row.unit ?? ''),
      assignedTo:    row.assignedTo    ? String(row.assignedTo)    : '',
      areaId:        row.areaId        ? String(row.areaId)        : '',
      teamId:        row.teamId        ? String(row.teamId)        : '',
      targetValue:  String(row.targetValue ?? ''),
      baselineValue:  String(row.baselineValue ?? ''),
      direction:  String(row.direction ?? ''),
    })
  }, [data])

  const set = (key: string, val: string) => setForm(f => ({ ...f, [key]: val }))

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    const body: Record<string, unknown> = { ...form }
    for (const k of ['assignedTo', 'areaId', 'teamId']) {
      if (body[k]) body[k] = Number(body[k])
      else if (k === 'areaId' || k === 'teamId') body[k] = null
      else delete body[k]
    }
    if (!body.unit)          delete body.unit
    if (!body.targetValue)   delete body.targetValue
    if (!body.baselineValue) delete body.baselineValue
    if (!body.direction)     delete body.direction
    const result = await mutate(body) as ApiList
    if (result) router('/kpis')
  }

  return (
    <div className="max-w-xl space-y-4">
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="icon" onClick={() => router(-1)}>
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <h1 className="text-xl font-semibold">Edit KPI</h1>
        {canArchive && (
          <ArchiveButton noun="KPI" archive={() => api.kpis.archive(Number(id))} onDone={() => router('/kpis')} />
        )}
      </div>

      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-sm">KPI details</CardTitle></CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <Field label="Name *">
              <Input required value={form.name} onChange={e => set('name', e.target.value)} />
            </Field>
            <Field label="Description">
              <Textarea rows={2} value={form.description} onChange={e => set('description', e.target.value)} />
            </Field>
            <div className="grid grid-cols-2 gap-4">
              <Field label="Assigned To">
                <Select value={form.assignedTo} onValueChange={v => set('assignedTo', v)}>
                  <SelectTrigger><SelectValue placeholder="Select…" /></SelectTrigger>
                  <SelectContent>
                    {users.map((u: Record<string, unknown>) => (
                      <SelectItem key={String(u.id ?? "")} value={String(u.id)}>{String(u.firstName ?? "")} {String(u.lastName ?? "")}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field label="Direction">
                <Select value={form.direction} onValueChange={v => set('direction', v)}>
                  <SelectTrigger><SelectValue placeholder="Select…" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="higher_better">Higher is Better</SelectItem>
                    <SelectItem value="lower_better">Lower is Better</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
              <Field label="Unit">
                <Input value={form.unit} onChange={e => set('unit', e.target.value)} placeholder="e.g. %, hrs" />
              </Field>
              <Field label="Target Value">
                <Input type="number" value={form.targetValue} onChange={e => set('targetValue', e.target.value)} />
              </Field>
              <Field label="Baseline Value">
                <Input type="number" value={form.baselineValue} onChange={e => set('baselineValue', e.target.value)} />
              </Field>
              <Field label="Area">
                <Select value={form.areaId} onValueChange={v => set('areaId', v)}>
                  <SelectTrigger><SelectValue placeholder="Select…" /></SelectTrigger>
                  <SelectContent>
                    {areas.map((a: Record<string, unknown>) => <SelectItem key={String(a.id ?? "")} value={String(a.id)}>{String(a.name ?? "")}</SelectItem>)}
                  </SelectContent>
                </Select>
              </Field>
              <Field label="Team">
                <Select value={form.teamId} onValueChange={v => set('teamId', v)}>
                  <SelectTrigger><SelectValue placeholder="Select…" /></SelectTrigger>
                  <SelectContent>
                    {teams.map((t: Record<string, unknown>) => <SelectItem key={String(t.id ?? "")} value={String(t.id)}>{String(t.name ?? "")}</SelectItem>)}
                  </SelectContent>
                </Select>
              </Field>
            </div>
            {error && <p className="text-sm text-destructive">{error}</p>}
            <div className="flex gap-2 pt-2">
              <Button type="submit" disabled={pending}>
                {pending ? 'Saving…' : 'Save Changes'}
              </Button>
              <Button type="button" variant="outline" onClick={() => router(-1)}>Cancel</Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
