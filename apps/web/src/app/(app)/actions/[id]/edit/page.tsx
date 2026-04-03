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
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select'
import { ArrowLeft } from 'lucide-react'

export default function EditActionPage() {
  const id = useParams<{ id: string }>()?.id
  const router  = useRouter()

  const { status, data } = useQuery(() => api.actions.get(Number(id)), [id])

  const { data: statusData }   = useQuery(() => api.lookups.statuses('action'), [])
  const { data: priorityData } = useQuery(() => api.lookups.priorities(),       [])
  const { data: usersData }    = useQuery(() => api.lookups.users(),            [])

  const statuses   = unwrapList(statusData  )
  const priorities = unwrapList(priorityData)
  const users      = unwrapList(usersData   )

  const lookupsReady = statuses.length > 0 && priorities.length > 0 && users.length > 0

  const { mutate, pending, error } = useMutation(
    (body: unknown) => api.actions.update(Number(id), body),
  )
  const { mutate: mutateStatus, pending: pendingStatus, error: statusError } = useMutation(
    (body: unknown) => api.actions.updateStatus(Number(id), body),
  )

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
    if (!action) return
    setForm({
      title:  String(action.title ?? ''),
      description:  String(action.description ?? ''),
      statusId:    String(action.statusId    ?? ''),
      priorityId:  String(action.priorityId  ?? ''),
      dueDate:     action.dueDate ? String(action.dueDate).slice(0, 10) : '',
      assignedTo:  String(action.assignedTo  ?? ''),
    })
  }, [data])

  const set = (key: string, val: string) => setForm(f => ({ ...f, [key]: val }))

  const originalStatusId = String(unwrapRecord(data)?.statusId ?? '')

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()

    // Status change goes through the transition endpoint
    if (form.statusId && form.statusId !== originalStatusId) {
      const fromStatus = statuses.find((s: Record<string, unknown>) => String(s.id) === originalStatusId)
      const toStatus   = statuses.find((s: Record<string, unknown>) => String(s.id) === form.statusId)
      if (fromStatus && toStatus) {
        const res = await mutateStatus({
          toStatusId:     toStatus.id,
          toStatusCode:   toStatus.code,
          fromStatusCode: fromStatus.code,
        }) as ApiList
        if (!res) return
      }
    }

    // Update other fields
    const body: Record<string, unknown> = {}
    if (form.title       !== undefined) body.title       = form.title
    if (form.description !== undefined) body.description = form.description
    if (form.dueDate)                   body.dueDate     = form.dueDate
    if (form.priorityId)                body.priorityId  = Number(form.priorityId)
    if (form.assignedTo)                body.assignedTo  = Number(form.assignedTo)

    const result = await mutate(body) as ApiList
    if (result) {
      router.refresh()
      router.push(`/actions/${id}`)
    }
  }

  if (status === 'loading' || status === 'idle') {
    return <div className="text-sm text-foreground">Loading…</div>
  }
  if (status === 'error') {
    return <div className="text-sm text-destructive">Could not load action.</div>
  }
  if (!lookupsReady) {
    return <div className="text-sm text-foreground">Loading options…</div>
  }

  return (
    <div className="max-w-xl space-y-4">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="sm" onClick={() => router.back()}>
          <ArrowLeft className="h-4 w-4 mr-1" /> Back
        </Button>
        <h1 className="text-xl font-semibold">Edit Action</h1>
      </div>

      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-sm">Action details</CardTitle></CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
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
                    {statuses.map((s: Record<string, unknown>) => (
                      <SelectItem key={String(s.id ?? "")} value={String(s.id)}>{String(s.label ?? "")}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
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

            {(error || statusError) && (
              <p className="text-sm text-destructive">{statusError || error}</p>
            )}

            <div className="flex gap-2 pt-1">
              <Button type="submit" disabled={pending || pendingStatus}>
                {(pending || pendingStatus) ? 'Saving…' : 'Save changes'}
              </Button>
              <Button type="button" variant="outline" onClick={() => router.back()}>Cancel</Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label>{label}</Label>
      {children}
    </div>
  )
}
