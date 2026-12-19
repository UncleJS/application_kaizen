import { useState, useEffect, FormEvent } from 'react'
import { useQuery, useMutation } from '@/hooks/use-api'
import { api, unwrapList, type StatusTransition, unwrapRecord } from '@/lib/api'
import { useRecordVersion } from '@/hooks/use-record-version'
import { StaleWriteBanner } from '@/components/shared/stale-write-banner'
import { lookupGate, MissingLookups } from '@/app/(app)/items/lookup-gate'
import { fmtDateForInput } from '@/lib/utils'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button }   from '@/components/ui/button'
import { Input }    from '@/components/ui/input'
import { DateOnlyInput } from '@/components/ui/date-only-input'
import { Textarea } from '@/components/ui/textarea'
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select'
import { ArrowLeft } from 'lucide-react'
import { useNavigate, useParams } from 'react-router-dom'
import { ACTION_STATUS_TRANSITIONS } from '@kaizen/shared'
import { Field } from '@/components/shared/field'

export default function EditActionPage() {
  const id = useParams().id
  const router  = useNavigate()

  const { status, data, refetch } = useQuery(() => api.actions.get(Number(id)), [id])

  const statusQ   = useQuery(() => api.lookups.statuses('action'), [])
  const priorityQ = useQuery(() => api.lookups.priorities(),       [])
  const usersQ    = useQuery(() => api.lookups.users(),            [])

  const statuses   = unwrapList(statusQ.data  )
  const priorities = unwrapList(priorityQ.data)
  const users      = unwrapList(usersQ.data   )

  const gate = lookupGate({ statuses: statusQ, priorities: priorityQ, users: usersQ })

  const loaded = unwrapRecord(data)
  const version = useRecordVersion(loaded)

  const { mutate, pending, error } = useMutation(
    (body: Record<string, unknown>) => api.actions.update(Number(id), version.withVersion(body)),
    { onError: version.onError },
  )
  const { mutate: mutateStatus, pending: pendingStatus, error: statusError } = useMutation(
    (body: StatusTransition) => api.actions.updateStatus(Number(id), body),
    { onError: version.onError },
  )
  const [partial, setPartial] = useState(false)
  // Optional reason for a status change; stored as the audit row's note.
  const [statusNote, setStatusNote] = useState('')

  const [form, setForm] = useState({
    title:       '',
    description: '',
    statusId:    '',
    priorityId:  '',
    dueDate:     '',
    assignedTo:  '',
  })

  useEffect(() => {
    const action = unwrapRecord(data)
    if (Object.keys(action).length === 0) return
    setForm({
      title:  String(action.title ?? ''),
      description:  String(action.description ?? ''),
      statusId:    String(action.statusId    ?? ''),
      priorityId:  String(action.priorityId  ?? ''),
      dueDate:     fmtDateForInput(action.dueDate as string | null),
      assignedTo:  String(action.assignedTo  ?? ''),
    })
  }, [data])

  const set = (key: string, val: string) => setForm(f => ({ ...f, [key]: val }))

  // The status the server holds now (fresh after each save).
  const currentStatusId = String(version.record.statusId ?? '')

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setPartial(false)

    // 1. Update the other fields
    const body: Record<string, unknown> = {}
    if (form.title       !== undefined) body.title       = form.title
    if (form.description !== undefined) body.description = form.description
    body.dueDate = form.dueDate || null
    if (form.priorityId)                body.priorityId  = Number(form.priorityId)
    if (form.assignedTo)                body.assignedTo  = Number(form.assignedTo)

    const result = await mutate(body)
    if (!result) return
    const fresh = version.accept(result)
    const fromStatusId = String(fresh.statusId ?? currentStatusId)

    // 2. Status change through the transition endpoint, from the fresh status
    if (form.statusId && form.statusId !== fromStatusId) {
      const fromStatus = statuses.find((s) => String(s.id) === fromStatusId)
      const toStatus   = statuses.find((s) => String(s.id) === form.statusId)
      if (fromStatus && toStatus) {
        const res = await mutateStatus({
          toStatusId:        Number(toStatus.id),
          toStatusCode:      String(toStatus.code ?? ''),
          fromStatusCode:    String(fromStatus.code ?? ''),
          expectedUpdatedAt: version.expected(),
          ...(statusNote.trim() ? { note: statusNote.trim() } : {}),
        })
        if (!res) { setPartial(true); return }
        version.accept(res)
      }
    }

    router(`/actions/${id}`)
  }

  if (status === 'loading' || status === 'idle') {
    return <div className="text-sm text-foreground">Loading…</div>
  }
  if (status === 'error') {
    return <div className="text-sm text-destructive">Could not load action.</div>
  }
  if (gate) return gate

  return (
    <div className="max-w-xl space-y-4">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="sm" onClick={() => router(-1)}>
          <ArrowLeft className="h-4 w-4 mr-1" /> Back
        </Button>
        <h1 className="text-xl font-semibold">Edit Action</h1>
      </div>

      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-sm">Action details</CardTitle></CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <StaleWriteBanner stale={version.stale} onReload={refetch} noun="action" />
            <MissingLookups lists={{ statuses, users }} />
            <Field label="Title *">
              <Input required value={form.title} onChange={e => set('title', e.target.value)} />
            </Field>
            <Field label="Description">
              <Textarea rows={3} value={form.description} onChange={e => set('description', e.target.value)} />
            </Field>

            <div className="grid grid-cols-2 gap-4">
              <Field label="Status *">
                <Select value={form.statusId} onValueChange={v => set('statusId', v)}>
                  <SelectTrigger><SelectValue placeholder="Select…" /></SelectTrigger>
                  <SelectContent>
                    {statusChoices(statuses, currentStatusId).map((s: Record<string, unknown>) => (
                      <SelectItem key={String(s.id ?? "")} value={String(s.id)}>{String(s.label ?? "")}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              {!!form.statusId && form.statusId !== currentStatusId && (
                <div className="col-span-2">
                  <Field label="Reason / note">
                    <Textarea
                      rows={2}
                      maxLength={1000}
                      placeholder="Why is the status changing? (optional, kept in the audit log)"
                      value={statusNote}
                      onChange={e => setStatusNote(e.target.value)}
                    />
                  </Field>
                </div>
              )}
              <Field label="Priority">
                <Select value={form.priorityId} onValueChange={v => set('priorityId', v)}>
                  <SelectTrigger><SelectValue placeholder="Select…" /></SelectTrigger>
                  <SelectContent>
                    {priorities.map((p: Record<string, unknown>) => (
                      <SelectItem key={String(p.id ?? "")} value={String(p.id)}>{String(p.label ?? "")}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field label="Due date">
                <DateOnlyInput
                  value={form.dueDate}
                  onChange={v => set('dueDate', v)}
                />
              </Field>
              <Field label="Assigned To *">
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
            </div>

            {error && <p className="text-sm text-destructive">{error}</p>}
            {statusError && (
              <p className="text-sm text-destructive">
                {partial ? `Details saved, but the status change failed: ${statusError}` : statusError}
              </p>
            )}

            <div className="flex gap-2 pt-1">
              <Button type="submit" disabled={pending || pendingStatus}>
                {(pending || pendingStatus) ? 'Saving…' : 'Save changes'}
              </Button>
              <Button type="button" variant="outline" onClick={() => router(-1)}>Cancel</Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}

// The current status plus the statuses it may move to next
// (ACTION_STATUS_TRANSITIONS), so the form never offers an illegal change.
function statusChoices(statuses: Record<string, unknown>[], currentStatusId: string) {
  const current = statuses.find((s) => String(s.id) === currentStatusId)
  const currentCode = String(current?.code ?? '')
  if (!currentCode) {
    return statuses.filter((s) => String(s.id) === currentStatusId)
  }
  const allowed = new Set([currentCode, ...(ACTION_STATUS_TRANSITIONS[currentCode] ?? [])])
  return statuses.filter((s) => allowed.has(String(s.code ?? '')))
}
