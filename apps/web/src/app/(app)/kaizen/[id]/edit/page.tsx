'use client'

import { useState, useEffect, FormEvent } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { useQuery, useMutation } from '@/hooks/use-api'
import { api, unwrapList, type ApiList, unwrapRecord} from '@/lib/api'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button }   from '@/components/ui/button'
import { Input }    from '@/components/ui/input'
import { DateOnlyInput } from '@/components/ui/date-only-input'
import { Label }    from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { ArrowLeft } from 'lucide-react'
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select'

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1">
      <Label className="text-xs text-foreground">{label}</Label>
      {children}
    </div>
  )
}

export default function EditKaizenPage() {
  const id = useParams<{ id: string }>()?.id
  const router = useRouter()

  const { data } = useQuery(() => api.kaizen.get(Number(id)), [id])

  const { data: statusData } = useQuery(() => api.lookups.statuses('kaizen_event'), [])
  const { data: areaData }   = useQuery(() => api.lookups.areas(),            [])
  const { data: teamData }   = useQuery(() => api.lookups.teams(),            [])
  const { data: userData }   = useQuery(() => api.lookups.users(),            [])

  const statuses = unwrapList(statusData)
  const areas    = unwrapList(areaData  )
  const teams    = unwrapList(teamData  )
  const users    = unwrapList(userData  )

  const { mutate, pending, error } = useMutation((body: unknown) => api.kaizen.update(Number(id), body))

  const [form, setForm] = useState({
    title:       '',
    description: '',
    statusId:    '',
    assignedTo:  '',
    areaId:      '',
    teamId:      '',
    startDate:   '',
    endDate:     '',
  })

  useEffect(() => {
    const row = unwrapRecord(data)
    if (!row) return
    setForm({
      title:  String(row.title ?? ''),
      description:  String(row.description ?? ''),
      statusId:    row.statusId     ? String(row.statusId)    : '',
      assignedTo:  row.assignedTo   ? String(row.assignedTo)  : '',
      areaId:      row.areaId       ? String(row.areaId)      : '',
      teamId:      row.teamId       ? String(row.teamId)      : '',
      startDate:   row.startDate    ? String(row.startDate).slice(0, 10) : '',
      endDate:     row.endDate      ? String(row.endDate).slice(0, 10)   : '',
    })
  }, [data])

  const set = (key: string, val: string) => setForm(f => ({ ...f, [key]: val }))

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    const body: Record<string, unknown> = { ...form }
    for (const k of ['statusId', 'assignedTo', 'areaId', 'teamId']) {
      if (body[k]) body[k] = Number(body[k])
      else delete body[k]
    }
    if (!body.startDate) delete body.startDate
    if (!body.endDate)   delete body.endDate
    const result = await mutate(body) as ApiList
    if (result) router.push(`/kaizen`)
  }

  return (
    <div className="max-w-xl space-y-4">
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="icon" onClick={() => router.back()}>
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <h1 className="text-xl font-semibold">Edit Kaizen Event</h1>
      </div>

      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-sm">Event details</CardTitle></CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <Field label="Title *">
              <Input required value={form.title} onChange={e => set('title', e.target.value)} />
            </Field>
            <Field label="Description">
              <Textarea rows={3} value={form.description} onChange={e => set('description', e.target.value)} />
            </Field>
            <div className="grid grid-cols-2 gap-4">
              <Field label="Status">
                <Select value={form.statusId} onValueChange={v => set('statusId', v)}>
                  <SelectTrigger><SelectValue placeholder="Select…" /></SelectTrigger>
                  <SelectContent>
                    {statuses.map((s: Record<string, unknown>) => <SelectItem key={String(s.id ?? "")} value={String(s.id)}>{String(s.label ?? "")}</SelectItem>)}
                  </SelectContent>
                </Select>
              </Field>
              <Field label="Assigned To">
                <Select value={form.assignedTo} onValueChange={v => set('assignedTo', v)}>
                  <SelectTrigger><SelectValue placeholder="Select…" /></SelectTrigger>
                  <SelectContent>
                    {users.map((u: Record<string, unknown>) => <SelectItem key={String(u.id ?? "")} value={String(u.id)}>{String(u.firstName ?? "")} {String(u.lastName ?? "")}</SelectItem>)}
                  </SelectContent>
                </Select>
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
              <Field label="Start Date">
                <DateOnlyInput value={form.startDate} onChange={v => set('startDate', v)} />
              </Field>
              <Field label="End Date">
                <DateOnlyInput value={form.endDate} onChange={v => set('endDate', v)} />
              </Field>
            </div>
            {error && <p className="text-sm text-destructive">{error}</p>}
            <div className="flex gap-2 pt-2">
              <Button type="submit" disabled={pending}>
                {pending ? 'Saving…' : 'Save Changes'}
              </Button>
              <Button type="button" variant="outline" onClick={() => router.back()}>Cancel</Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
