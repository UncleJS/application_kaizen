import { useState, useEffect, FormEvent } from 'react'
import { useQuery, useMutation } from '@/hooks/use-api'
import { api, listAllTemplates, unwrapList, unwrapRecord } from '@/lib/api'
import { useRecordVersion } from '@/hooks/use-record-version'
import { StaleWriteBanner } from '@/components/shared/stale-write-banner'
import { fmtDateForInput } from '@/lib/utils'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button }   from '@/components/ui/button'
import { DateOnlyInput } from '@/components/ui/date-only-input'
import { Textarea } from '@/components/ui/textarea'
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select'
import { ArrowLeft } from 'lucide-react'
import { useNavigate, useParams } from 'react-router-dom'
import { Field } from '@/components/shared/field'


export default function EditAuditRunPage() {
  const id = useParams().id
  const router = useNavigate()

  const { status, data, refetch } = useQuery(() => api.audit.runs.get(Number(id)), [id])
  const record  = data ? unwrapRecord(data) : undefined
  const version = useRecordVersion(record)

  const templatesQ = useQuery(() => listAllTemplates(),                   [])
  const statusQ    = useQuery(() => api.lookups.statuses('audit_run'),    [])
  const usersQ     = useQuery(() => api.lookups.users(),                  [])
  const templatesData = templatesQ.data
  const statusData    = statusQ.data
  const usersData     = usersQ.data
  const lookupQueries = [templatesQ, statusQ, usersQ]

  const templates = unwrapList(templatesData)
  const statuses  = unwrapList(statusData   )
  const users     = unwrapList(usersData    )

  const lookupsLoading = lookupQueries.some(q => q.status === 'loading' || q.status === 'idle')
  const lookupError    = lookupQueries.find(q => q.status === 'error')?.error

  const { mutate, pending, error } = useMutation(
    (body: Record<string, unknown>) => api.audit.runs.update(Number(id), version.withVersion(body)),
    { onError: version.onError },
  )

  const [form, setForm] = useState({
    templateId:  '',
    statusId:    '',
    assignedTo:  '',
    scheduledAt: '',
    notes:       '',
  })

  useEffect(() => {
    if (!record || Object.keys(record).length === 0) return
    const run = record
    setForm({
      templateId:  String(run.templateId  ?? ''),
      statusId:    String(run.statusId    ?? ''),
      assignedTo:  String(run.assignedTo  ?? ''),
      scheduledAt: fmtDateForInput(run.scheduledAt as string | null),
      notes:  String(run.notes ?? ''),
    })
  }, [record])

  const set = (key: string, val: string) => setForm(f => ({ ...f, [key]: val }))

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    const body: Record<string, unknown> = {
      scheduledAt: form.scheduledAt || null,
      notes: form.notes.trim() ? form.notes : null,
    }
    if (form.statusId)    body.statusId    = Number(form.statusId)
    if (form.assignedTo)  body.assignedTo  = Number(form.assignedTo)

    const result = await mutate(body)
    if (result) {
      version.accept(result)
      router(`/audit/runs/${id}`)
    }
  }

  if (status === 'loading' || status === 'idle') {
    return <div className="text-sm text-foreground">Loading…</div>
  }
  if (status === 'error') {
    return <div className="text-sm text-destructive">Could not load audit run.</div>
  }
  if (lookupsLoading) {
    return <div className="text-sm text-foreground">Loading options…</div>
  }
  if (lookupError) {
    return <div className="text-sm text-destructive">Could not load form options: {lookupError}</div>
  }
  if (users.length === 0) {
    return <div className="text-sm text-foreground">No users are available to assign as auditor.</div>
  }

  return (
    <div className="max-w-xl space-y-4">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="sm" onClick={() => router(-1)}>
          <ArrowLeft className="h-4 w-4 mr-1" /> Back
        </Button>
        <h1 className="text-xl font-semibold">Edit Audit Run</h1>
      </div>

      <StaleWriteBanner stale={version.stale} onReload={refetch} noun="audit run" />

      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-sm">Audit run details</CardTitle></CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">

            <Field label="Template">
              <Select value={form.templateId} onValueChange={v => set('templateId', v)} disabled>
                <SelectTrigger><SelectValue placeholder="Select template…" /></SelectTrigger>
                <SelectContent>
                  {templates.map((t: Record<string, unknown>) => (
                    <SelectItem key={String(t.id ?? "")} value={String(t.id)}>{String(t.name ?? "")}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-foreground">Template cannot be changed after creation.</p>
            </Field>

            <div className="grid grid-cols-2 gap-4">
              <Field label="Status">
                <Select value={form.statusId} onValueChange={v => set('statusId', v)}>
                  <SelectTrigger><SelectValue placeholder="Select…" /></SelectTrigger>
                  <SelectContent>
                    {statuses.map((s: Record<string, unknown>) => (
                      <SelectItem key={String(s.id ?? "")} value={String(s.id)}>{String(s.label ?? "")}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>

              <Field label="Scheduled Date">
                <DateOnlyInput
                  value={form.scheduledAt}
                  onChange={v => set('scheduledAt', v)}
                />
              </Field>
            </div>

            <Field label="Auditor *">
              <Select value={form.assignedTo} onValueChange={v => set('assignedTo', v)}>
                <SelectTrigger><SelectValue placeholder="Select user…" /></SelectTrigger>
                <SelectContent>
                  {users.map((u: Record<string, unknown>) => (
                    <SelectItem key={String(u.id ?? "")} value={String(u.id)}>
                      {String(u.firstName ?? "")} {String(u.lastName ?? "")}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>

            <Field label="Notes">
              <Textarea
                rows={2}
                value={form.notes}
                onChange={e => set('notes', e.target.value)}
              />
            </Field>

            {error && <p className="text-sm text-destructive">{error}</p>}

            <div className="flex gap-2 pt-1">
              <Button type="submit" disabled={pending}>
                {pending ? 'Saving…' : 'Save changes'}
              </Button>
              <Button type="button" variant="outline" onClick={() => router(-1)}>
                Cancel
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
