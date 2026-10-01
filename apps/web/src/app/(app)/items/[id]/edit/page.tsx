import { FormEvent } from 'react'
import { useQuery, useMutation } from '@/hooks/use-api'
import { useFormFromQuery } from '@/hooks/use-form-from-query'
import { api, type ApiList, unwrapList, unwrapRecord } from '@/lib/api'
import { fmtDateForInput } from '@/lib/utils'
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
import { useNavigate, useParams } from 'react-router-dom'
import { ITEM_STATUS_TRANSITIONS } from '@kaizen/shared'

export default function EditItemPage() {
  const id = useParams().id
  const router = useNavigate()

  const { status, data } = useQuery(() => api.items.get(Number(id)), [id])

  const { data: typesData }    = useQuery(() => api.lookups.itemTypes(),         [])
  const { data: catsData }     = useQuery(() => api.lookups.categories(),        [])
  const { data: statusData }   = useQuery(() => api.lookups.statuses('item'),    [])
  const { data: priorityData } = useQuery(() => api.lookups.priorities(),        [])
  const { data: impactData }   = useQuery(() => api.lookups.impacts(),           [])
  const { data: likelihoodData } = useQuery(() => api.lookups.likelihoods(),     [])
  const { data: usersData }    = useQuery(() => api.lookups.users(),             [])

  const types      = unwrapList(typesData   )
  const categories = unwrapList(catsData    )
  const statuses   = unwrapList(statusData  )
  const priorities = unwrapList(priorityData)
  const impacts      = unwrapList(impactData  )
  const likelihoods  = unwrapList(likelihoodData)
  const users        = unwrapList(usersData   )

  // All lookups must be loaded before rendering Selects (prevents race where
  // form value is set but <SelectItem> options haven't mounted yet — Radix
  // would show "Select…" even though a value is selected).
  const lookupsReady =
    types.length > 0 &&
    categories.length > 0 &&
    statuses.length > 0 &&
    priorities.length > 0 &&
    impacts.length > 0 &&
    users.length > 0

  const { mutate, pending, error } = useMutation(
    (body: unknown) => api.items.update(Number(id), body),
  )
  const { mutate: mutateStatus, pending: pendingStatus, error: statusError } = useMutation(
    (body: unknown) => api.items.updateStatus(Number(id), body),
  )

  const [form, setForm] = useFormFromQuery(unwrapRecord(data), (item) => ({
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

  // Track the original statusId so we can detect changes
  const originalStatusId = String(unwrapRecord(data)?.statusId ?? '')

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()

    // 1. Handle status change separately via the status transition endpoint
    if (form.statusId && form.statusId !== originalStatusId) {
      const fromStatus = statuses.find((s: Record<string, unknown>) => String(s.id) === originalStatusId)
      const toStatus   = statuses.find((s: Record<string, unknown>) => String(s.id) === form.statusId)
      if (fromStatus && toStatus) {
        const statusResult = await mutateStatus({
          toStatusId:     toStatus.id,
          toStatusCode:   toStatus.code,
          fromStatusCode: fromStatus.code,
        }) as ApiList
        if (!statusResult) return // status update failed — error shown by statusError
      }
    }

    // 2. Update all other fields (statusId excluded — handled above)
    const body: Record<string, unknown> = {}
    for (const k of ['title', 'description', 'dueDate']) {
      if ((form as Record<string, unknown>)[k] !== undefined) body[k] = (form as Record<string, unknown>)[k]
    }
    for (const k of ['itemTypeId','categoryId','priorityId','impactId','likelihoodId','assignedTo']) {
      if ((form as Record<string, unknown>)[k]) body[k] = Number((form as Record<string, unknown>)[k])
    }
    if (!body.dueDate) delete body.dueDate

    const result = await mutate(body) as ApiList
    if (result) {
      router(`/items/${id}`)
    }
  }

  if (status === 'loading' || status === 'idle') {
    return <div className="text-sm text-foreground">Loading…</div>
  }
  if (status === 'error') {
    return <div className="text-sm text-destructive">Could not load item.</div>
  }
  if (!lookupsReady) {
    return <div className="text-sm text-foreground">Loading options…</div>
  }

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
                    {statusChoices(statuses, originalStatusId).map((s: Record<string, unknown>) => (
                      <SelectItem key={String(s.id ?? "")} value={String(s.id)}>{String(s.label ?? "")}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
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

            {(error || statusError) && (
              <p className="text-sm text-destructive">{statusError || error}</p>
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

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label>{label}</Label>
      {children}
    </div>
  )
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
