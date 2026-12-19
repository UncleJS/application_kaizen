import { FormEvent, useState } from 'react'
import { useQuery, useMutation } from '@/hooks/use-api'
import { useFormFromQuery } from '@/hooks/use-form-from-query'
import { api, type StatusTransition, unwrapList, unwrapRecord } from '@/lib/api'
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
import { ITEM_STATUS_TRANSITIONS } from '@kaizen/shared'
import { Field } from '@/components/shared/field'

export default function EditItemPage() {
  const id = useParams().id
  const router = useNavigate()

  const { status, data, refetch } = useQuery(() => api.items.get(Number(id)), [id])

  const typesQ      = useQuery(() => api.lookups.itemTypes(),         [])
  const catsQ       = useQuery(() => api.lookups.categories(),        [])
  const statusQ     = useQuery(() => api.lookups.statuses('item'),    [])
  const priorityQ   = useQuery(() => api.lookups.priorities(),        [])
  const impactQ     = useQuery(() => api.lookups.impacts(),           [])
  const likelihoodQ = useQuery(() => api.lookups.likelihoods(),       [])
  const usersQ      = useQuery(() => api.lookups.users(),             [])

  const types        = unwrapList(typesQ.data     )
  const categories   = unwrapList(catsQ.data      )
  const statuses     = unwrapList(statusQ.data    )
  const priorities   = unwrapList(priorityQ.data  )
  const impacts      = unwrapList(impactQ.data    )
  const likelihoods  = unwrapList(likelihoodQ.data)
  const users        = unwrapList(usersQ.data     )

  // All lookups must have finished loading before rendering Selects (Radix
  // shows "Select…" when the value's <SelectItem> has not mounted yet).
  const gate = lookupGate({
    'item types': typesQ, categories: catsQ, statuses: statusQ, priorities: priorityQ,
    impacts: impactQ, likelihoods: likelihoodQ, users: usersQ,
  })

  const loaded = unwrapRecord(data)
  const version = useRecordVersion(loaded)

  const { mutate, pending, error } = useMutation(
    (body: Record<string, unknown>) => api.items.update(Number(id), version.withVersion(body)),
    { onError: version.onError },
  )
  const { mutate: mutateStatus, pending: pendingStatus, error: statusError } = useMutation(
    (body: StatusTransition) => api.items.updateStatus(Number(id), body),
    { onError: version.onError },
  )
  const [partial, setPartial] = useState(false)
  // Optional reason for a status change; stored as the history row's note.
  const [statusNote, setStatusNote] = useState('')

  const [form, setForm] = useFormFromQuery(loaded, (item) => ({
    title:       String(item.title       ?? ''),
    description: String(item.description ?? ''),
    itemTypeId:  String(item.itemTypeId  ?? ''),
    categoryId:  String(item.categoryId  ?? ''),
    statusId:    String(item.statusId    ?? ''),
    priorityId:  String(item.priorityId  ?? ''),
    impactId:     String(item.impactId     ?? ''),
    likelihoodId: String(item.likelihoodId ?? ''),
    dueDate:     fmtDateForInput(item.dueDate as string | null),
    assignedTo:  String(item.assignedTo  ?? ''),
  }))

  const set = (key: string, val: string) => setForm(f => ({ ...f, [key]: val }))

  // The status the server holds now (fresh after each save), so a retry
  // after a partial failure transitions from the right status.
  const currentStatusId = String(version.record.statusId ?? '')

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setPartial(false)

    // 1. Update all other fields (statusId goes through the transition endpoint)
    const body: Record<string, unknown> = {}
    for (const k of ['title', 'description']) {
      if ((form as Record<string, unknown>)[k] !== undefined) body[k] = (form as Record<string, unknown>)[k]
    }
    for (const k of ['itemTypeId','categoryId','priorityId','impactId','likelihoodId','assignedTo']) {
      if ((form as Record<string, unknown>)[k]) body[k] = Number((form as Record<string, unknown>)[k])
    }
    body.dueDate = form.dueDate || null

    const result = await mutate(body)
    if (!result) return
    const fresh = version.accept(result)
    const fromStatusId = String(fresh.statusId ?? currentStatusId)

    // 2. Status change, from the fresh status with the fresh version
    if (form.statusId && form.statusId !== fromStatusId) {
      const fromStatus = statuses.find((s) => String(s.id) === fromStatusId)
      const toStatus   = statuses.find((s) => String(s.id) === form.statusId)
      if (fromStatus && toStatus) {
        const statusResult = await mutateStatus({
          toStatusId:        Number(toStatus.id),
          toStatusCode:      String(toStatus.code ?? ''),
          fromStatusCode:    String(fromStatus.code ?? ''),
          expectedUpdatedAt: version.expected(),
          ...(statusNote.trim() ? { note: statusNote.trim() } : {}),
        })
        if (!statusResult) { setPartial(true); return }
        version.accept(statusResult)
      }
    }

    router(`/items/${id}`)
  }

  if (status === 'loading' || status === 'idle') {
    return <div className="text-sm text-foreground">Loading…</div>
  }
  if (status === 'error') {
    return <div className="text-sm text-destructive">Could not load item.</div>
  }
  if (gate) return gate

  return (
    <div className="max-w-xl space-y-4">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="sm" onClick={() => router(-1)}>
          <ArrowLeft className="h-4 w-4 mr-1" /> Back
        </Button>
        <h1 className="text-xl font-semibold">Edit Item</h1>
      </div>

      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-sm">Item details</CardTitle></CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <StaleWriteBanner stale={version.stale} onReload={refetch} noun="item" />
            <MissingLookups lists={{ 'item types': types, statuses, users }} />
            <Field label="Title *">
              <Input required value={form.title} onChange={e => set('title', e.target.value)} />
            </Field>
            <Field label="Description">
              <Textarea rows={3} value={form.description} onChange={e => set('description', e.target.value)} />
            </Field>
            <div className="grid grid-cols-2 gap-4">
              <Field label="Type *">
                <Select value={form.itemTypeId} onValueChange={v => set('itemTypeId', v)}>
                  <SelectTrigger><SelectValue placeholder="Select…" /></SelectTrigger>
                  <SelectContent>
                    {types.map((t: Record<string, unknown>) => <SelectItem key={String(t.id ?? "")} value={String(t.id)}>{String(t.label ?? "")}</SelectItem>)}
                  </SelectContent>
                </Select>
              </Field>
              <Field label="Category">
                <Select value={form.categoryId} onValueChange={v => set('categoryId', v)}>
                  <SelectTrigger><SelectValue placeholder="Select…" /></SelectTrigger>
                  <SelectContent>
                    {categories.map((c: Record<string, unknown>) => <SelectItem key={String(c.id ?? "")} value={String(c.id)}>{String(c.label ?? "")}</SelectItem>)}
                  </SelectContent>
                </Select>
              </Field>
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
                      placeholder="Why is the status changing? (optional, shown in History)"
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
                    {priorities.map((p: Record<string, unknown>) => <SelectItem key={String(p.id ?? "")} value={String(p.id)}>{String(p.label ?? "")}</SelectItem>)}
                  </SelectContent>
                </Select>
              </Field>
              <Field label="Impact">
                <Select value={form.impactId} onValueChange={v => set('impactId', v)}>
                  <SelectTrigger><SelectValue placeholder="Select…" /></SelectTrigger>
                  <SelectContent>
                    {impacts.map((i: Record<string, unknown>) => <SelectItem key={String(i.id ?? "")} value={String(i.id)}>{String(i.label ?? "")}</SelectItem>)}
                  </SelectContent>
                </Select>
              </Field>
              <Field label="Likelihood">
                <Select value={form.likelihoodId || undefined} onValueChange={v => set('likelihoodId', v)}>
                  <SelectTrigger><SelectValue placeholder="Select…" /></SelectTrigger>
                  <SelectContent>
                    {likelihoods.map((l: Record<string, unknown>) => <SelectItem key={String(l.id ?? "")} value={String(l.id)}>{String(l.label ?? "")}</SelectItem>)}
                  </SelectContent>
                </Select>
              </Field>
              <Field label="Due date">
                <DateOnlyInput
                  value={form.dueDate}
                  onChange={v => set('dueDate', v)}
                />
              </Field>
            </div>
            <RiskScore impacts={impacts} likelihoods={likelihoods} impactId={form.impactId} likelihoodId={form.likelihoodId} />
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

function statusChoices(statuses: Record<string, unknown>[], currentStatusId: string) {
  const current = statuses.find((s) => String(s.id) === currentStatusId)
  const currentCode = String(current?.code ?? '')
  if (!currentCode) {
    return statuses.filter((s) => String(s.id) === currentStatusId)
  }
  const allowed = new Set([currentCode, ...(ITEM_STATUS_TRANSITIONS[currentCode] ?? [])])
  return statuses.filter((s) => allowed.has(String(s.code ?? '')))
}


function RiskScore({
  impacts, likelihoods, impactId, likelihoodId,
}: {
  impacts: Record<string, unknown>[]
  likelihoods: Record<string, unknown>[]
  impactId: string
  likelihoodId: string
}) {
  if (!impactId || !likelihoodId) return null
  const impact = impacts.find((i) => String(i.id) === impactId)
  const likelihood = likelihoods.find((l) => String(l.id) === likelihoodId)
  if (!impact || !likelihood) return null
  const score = Number(impact.sortOrder) * Number(likelihood.sortOrder)
  if (!Number.isFinite(score)) return null
  return <p className="text-sm">Risk score: <span className="font-medium">{score}</span></p>
}
