import { useState, useEffect, FormEvent } from 'react'
import { useQuery, useMutation } from '@/hooks/use-api'
import { api, unwrapList, unwrapRecord } from '@/lib/api'
import { fmtDateForInput } from '@/lib/utils'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button }   from '@/components/ui/button'
import { Input }    from '@/components/ui/input'
import { DateOnlyInput } from '@/components/ui/date-only-input'
import { Textarea } from '@/components/ui/textarea'
import { ArrowLeft } from 'lucide-react'
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select'
import { useNavigate, useParams } from 'react-router-dom'
import { Field as SharedField } from '@/components/shared/field'
import { useRecordVersion } from '@/hooks/use-record-version'
import { StaleWriteBanner } from '@/components/shared/stale-write-banner'
import { lookupGate, MissingLookups } from '@/app/(app)/items/lookup-gate'
import { parseDateOnly } from '@/lib/dates'

/** True when both dates are set and the end falls before the start. */
function endBeforeStart(startDate: string, endDate: string): boolean {
  const start = parseDateOnly(startDate)
  const end   = parseDateOnly(endDate)
  return Boolean(start && end && end.getTime() < start.getTime())
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <SharedField label={label} className="space-y-1" labelClassName="text-xs text-foreground">{children}</SharedField>
}

export default function EditKaizenPage() {
  const id = useParams().id
  const router = useNavigate()

  const { status, data, error: loadError, refetch } = useQuery(() => api.kaizen.get(Number(id)), [id])

  const statusQ = useQuery(() => api.lookups.statuses('kaizen_event'), [])
  const areaQ   = useQuery(() => api.lookups.areas(),            [])
  const teamQ   = useQuery(() => api.lookups.teams(),            [])
  const userQ   = useQuery(() => api.lookups.users(),            [])

  const statuses = unwrapList(statusQ.data)
  const areas    = unwrapList(areaQ.data  )
  const teams    = unwrapList(teamQ.data  )
  const users    = unwrapList(userQ.data  )

  const gate = lookupGate({ statuses: statusQ, areas: areaQ, teams: teamQ, users: userQ })

  const version = useRecordVersion(unwrapRecord(data))
  const { mutate, pending, error, setError } = useMutation(
    (body: Record<string, unknown>) => api.kaizen.update(Number(id), version.withVersion(body)),
    { onError: version.onError },
  )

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
    if (Object.keys(row).length === 0) return
    setForm({
      title:  String(row.title ?? ''),
      description:  String(row.description ?? ''),
      statusId:    row.statusId     ? String(row.statusId)    : '',
      assignedTo:  row.assignedTo   ? String(row.assignedTo)  : '',
      areaId:      row.areaId       ? String(row.areaId)      : '',
      teamId:      row.teamId       ? String(row.teamId)      : '',
      startDate:   fmtDateForInput(row.startDate as string | null),
      endDate:     fmtDateForInput(row.endDate   as string | null),
    })
  }, [data])

  const set = (key: string, val: string) => setForm(f => ({ ...f, [key]: val }))
  const datesBackwards = endBeforeStart(form.startDate, form.endDate)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (datesBackwards) {
      setError('End date must be on or after the start date.')
      return
    }
    const body: Record<string, unknown> = { ...form }
    for (const k of ['statusId', 'assignedTo', 'areaId', 'teamId']) {
      if (body[k]) body[k] = Number(body[k])
      else if (k === 'areaId' || k === 'teamId') body[k] = null
      else delete body[k]
    }
    body.startDate = form.startDate || null
    body.endDate = form.endDate || null
    const result = await mutate(body)
    if (!result) return
    version.accept(result)
    router(`/kaizen`)
  }

  if (status === 'loading' || status === 'idle') {
    return <div className="text-sm text-foreground">Loading…</div>
  }
  if (status === 'error') {
    return <div className="text-sm text-destructive">Could not load kaizen event: {loadError}</div>
  }
  if (gate) return gate

  return (
    <div className="max-w-xl space-y-4">
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="icon" onClick={() => router(-1)}>
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <h1 className="text-xl font-semibold">Edit Kaizen Event</h1>
      </div>

      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-sm">Event details</CardTitle></CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <StaleWriteBanner stale={version.stale} onReload={refetch} noun="kaizen event" />
            <MissingLookups lists={{ statuses, users }} />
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
            {datesBackwards && <p className="text-sm text-destructive">End date must be on or after the start date.</p>}
            {error && <p className="text-sm text-destructive">{error}</p>}
            <div className="flex gap-2 pt-2">
              <Button type="submit" disabled={pending || datesBackwards}>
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
