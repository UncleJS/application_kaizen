import { useState, FormEvent } from 'react'
import { useQuery, useMutation } from '@/hooks/use-api'
import { api, listAllTemplates, unwrapList, unwrapRecord } from '@/lib/api'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button }   from '@/components/ui/button'
import { DateOnlyInput } from '@/components/ui/date-only-input'
import { Textarea } from '@/components/ui/textarea'
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select'
import { ArrowLeft } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { Field } from '@/components/shared/field'


export default function NewAuditRunPage() {
  const router = useNavigate()

  const templatesQ = useQuery(() => listAllTemplates(), [])
  const statusQ    = useQuery(() => api.lookups.statuses('audit_run'), [])
  const usersQ     = useQuery(() => api.lookups.users(), [])
  const templatesData = templatesQ.data
  const statusData    = statusQ.data
  const usersData     = usersQ.data
  const lookupQueries = [templatesQ, statusQ, usersQ]

  const templates = unwrapList(templatesData)
  const statuses  = unwrapList(statusData   )
  const users     = unwrapList(usersData    )

  const lookupsLoading = lookupQueries.some(q => q.status === 'loading' || q.status === 'idle')
  const lookupError    = lookupQueries.find(q => q.status === 'error')?.error

  const { mutate, pending, error } = useMutation((body: unknown) => api.audit.runs.create(body))

  const [form, setForm] = useState({
    templateId:  '',
    statusId:    '',
    assignedTo:  '',
    scheduledAt: '',
    notes:       '',
  })

  const set = (key: string, val: string) => setForm(f => ({ ...f, [key]: val }))

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()

    if (!form.templateId) {
      alert('Please select a template.')
      return
    }
    if (!form.assignedTo) {
      alert('Please select an auditor.')
      return
    }

    const body: Record<string, unknown> = {
      templateId: Number(form.templateId),
      assignedTo: Number(form.assignedTo),
    }

    // Use first available status if none selected
    if (form.statusId) {
      body.statusId = Number(form.statusId)
    } else if (statuses.length > 0) {
      body.statusId = Number(statuses[0].id)
    } else {
      alert('No statuses available — check lookup data.')
      return
    }

    if (form.scheduledAt) body.scheduledAt = form.scheduledAt
    if (form.notes)       body.notes       = form.notes

    const result = await mutate(body)
    const created = unwrapRecord(result)
    if (created?.id) {
      router(`/audit/runs/${created.id}`)
    }
  }

  if (lookupsLoading) {
    return <div className="text-sm text-foreground">Loading options…</div>
  }
  if (lookupError) {
    return <div className="text-sm text-destructive">Could not load form options: {lookupError}</div>
  }
  if (templates.length === 0) {
    return (
      <div className="text-sm text-foreground space-y-2">
        <p>No checklist templates yet — create one first before starting a run.</p>
        <Link to="/audit/templates/new" className="text-primary hover:underline">Create a template</Link>
      </div>
    )
  }
  if (users.length === 0 || statuses.length === 0) {
    return <div className="text-sm text-foreground">Users and audit-run statuses must exist before a run can be started.</div>
  }

  return (
    <div className="max-w-xl space-y-4">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="sm" onClick={() => router(-1)}>
          <ArrowLeft className="h-4 w-4 mr-1" /> Back
        </Button>
        <h1 className="text-xl font-semibold">New Audit Run</h1>
      </div>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm">Audit run details</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">

            <Field label="Template *">
              <Select value={form.templateId} onValueChange={v => set('templateId', v)}>
                <SelectTrigger><SelectValue placeholder="Select template…" /></SelectTrigger>
                <SelectContent>
                  {templates.map((t: Record<string, unknown>) => (
                    <SelectItem key={String(t.id ?? "")} value={String(t.id)}>
                      {String(t.name ?? "")}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>

            <div className="grid grid-cols-2 gap-4">
              <Field label="Status">
                <Select value={form.statusId} onValueChange={v => set('statusId', v)}>
                  <SelectTrigger><SelectValue placeholder={String(statuses[0]?.label ?? 'Select…')} /></SelectTrigger>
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
                placeholder="Optional notes for this audit run…"
                value={form.notes}
                onChange={e => set('notes', e.target.value)}
              />
            </Field>

            {error && <p className="text-sm text-destructive">{error}</p>}

            <div className="flex gap-2 pt-1">
              <Button type="submit" disabled={pending || !form.assignedTo}>
                {pending ? 'Creating…' : 'Start audit run'}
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
