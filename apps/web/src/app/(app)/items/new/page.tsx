import { useState, FormEvent } from 'react'
import { useQuery, useMutation } from '@/hooks/use-api'
import { api, unwrapList, unwrapRecord } from '@/lib/api'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button }   from '@/components/ui/button'
import { Input }    from '@/components/ui/input'
import { DateOnlyInput } from '@/components/ui/date-only-input'
import { Textarea } from '@/components/ui/textarea'
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select'
import { useNavigate } from 'react-router-dom'
import { ITEM_INITIAL_STATUS } from '@kaizen/shared'
import { Field } from '@/components/shared/field'
import { lookupGate, MissingLookups } from '@/app/(app)/items/lookup-gate'

export default function NewItemPage() {
  const router = useNavigate()

  const typesQ    = useQuery(() => api.lookups.itemTypes(),         [])
  const catsQ     = useQuery(() => api.lookups.categories(),        [])
  const statusQ   = useQuery(() => api.lookups.statuses('item'),    [])
  const priorityQ = useQuery(() => api.lookups.priorities(),        [])
  const impactQ   = useQuery(() => api.lookups.impacts(),           [])
  const likelihoodQ = useQuery(() => api.lookups.likelihoods(),     [])
  const usersQ    = useQuery(() => api.lookups.users(),             [])

  const types      = unwrapList(typesQ.data   )
  const categories = unwrapList(catsQ.data    )
  const statuses   = unwrapList(statusQ.data  )
  // A new item always starts as Draft; the status changes after it is saved.
  const initialStatuses = statuses.filter((s: Record<string, unknown>) => s.code === ITEM_INITIAL_STATUS)
  const initialStatusId = initialStatuses[0] ? String(initialStatuses[0].id) : ''
  const priorities = unwrapList(priorityQ.data)
  const impacts      = unwrapList(impactQ.data  )
  const likelihoods  = unwrapList(likelihoodQ.data)
  const users        = unwrapList(usersQ.data   )

  const gate = lookupGate({
    'item types': typesQ, categories: catsQ, statuses: statusQ, priorities: priorityQ,
    impacts: impactQ, likelihoods: likelihoodQ, users: usersQ,
  })

  const { mutate, pending, error } = useMutation((body: unknown) => api.items.create(body))

  const [form, setForm] = useState({
    title:          '',
    description:    '',
    itemTypeId:     '',
    categoryId:     '',
    statusId:       '',
    priorityId:     '',
    impactId:       '',
    likelihoodId:   '',
    dueDate:        '',
    assignedToId:   '',
  })

  const set = (key: string, val: string) => setForm(f => ({ ...f, [key]: val }))

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    const body: Record<string, unknown> = { ...form, statusId: form.statusId || initialStatusId }
    // Convert IDs to numbers, strip empties
    for (const k of ['itemTypeId','categoryId','statusId','priorityId','impactId','likelihoodId','assignedToId']) {
      if (body[k]) body[k] = Number(body[k])
      else delete body[k]
    }
    if (!body.dueDate) delete body.dueDate
    // Rename assignedToId → assignedTo to match API schema
    if (body.assignedToId !== undefined) {
      body.assignedTo = body.assignedToId
      delete body.assignedToId
    }
    const result = await mutate(body)
    const created = unwrapRecord(result)
    if (created?.id) router(`/items/${created.id}`)
  }

  if (gate) return gate

  return (
    <div className="max-w-xl space-y-4">
      <h1 className="text-xl font-semibold">New Item</h1>
      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-sm">Item details</CardTitle></CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <MissingLookups lists={{ 'item types': types, statuses, users }} />
            <Field label="Title *">
              <Input required value={form.title} onChange={e => set('title', e.target.value)} />
            </Field>
            <Field label="Description">
              <Textarea rows={3} value={form.description} onChange={e => set('description', e.target.value)} />
            </Field>
            <div className="grid grid-cols-2 gap-4">
              <Field label="Type *">
                <Select onValueChange={v => set('itemTypeId', v)}>
                  <SelectTrigger><SelectValue placeholder="Select…" /></SelectTrigger>
                  <SelectContent>
                    {types.map((t: Record<string, unknown>) => <SelectItem key={String(t.id ?? "")} value={String(t.id)}>{String(t.label ?? "")}</SelectItem>)}
                  </SelectContent>
                </Select>
              </Field>
              <Field label="Category">
                <Select onValueChange={v => set('categoryId', v)}>
                  <SelectTrigger><SelectValue placeholder="Select…" /></SelectTrigger>
                  <SelectContent>
                    {categories.map((c: Record<string, unknown>) => <SelectItem key={String(c.id ?? "")} value={String(c.id)}>{String(c.label ?? "")}</SelectItem>)}
                  </SelectContent>
                </Select>
              </Field>
              <Field label="Status *">
                <Select value={form.statusId || initialStatusId} onValueChange={v => set('statusId', v)}>
                  <SelectTrigger><SelectValue placeholder="Select…" /></SelectTrigger>
                  <SelectContent>
                    {initialStatuses.map((s: Record<string, unknown>) => <SelectItem key={String(s.id ?? "")} value={String(s.id)}>{String(s.label ?? "")}</SelectItem>)}
                  </SelectContent>
                </Select>
              </Field>
              <Field label="Priority">
                <Select onValueChange={v => set('priorityId', v)}>
                  <SelectTrigger><SelectValue placeholder="Select…" /></SelectTrigger>
                  <SelectContent>
                    {priorities.map((p: Record<string, unknown>) => <SelectItem key={String(p.id ?? "")} value={String(p.id)}>{String(p.label ?? "")}</SelectItem>)}
                  </SelectContent>
                </Select>
              </Field>
              <Field label="Impact">
                <Select onValueChange={v => set('impactId', v)}>
                  <SelectTrigger><SelectValue placeholder="Select…" /></SelectTrigger>
                  <SelectContent>
                    {impacts.map((i: Record<string, unknown>) => <SelectItem key={String(i.id ?? "")} value={String(i.id)}>{String(i.label ?? "")}</SelectItem>)}
                  </SelectContent>
                </Select>
              </Field>
              <Field label="Likelihood">
                <Select onValueChange={v => set('likelihoodId', v)}>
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
              <Select onValueChange={v => set('assignedToId', v)}>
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

            <div className="flex gap-2 pt-1">
              <Button type="submit" disabled={pending || !form.assignedToId}>
                {pending ? 'Saving…' : 'Create item'}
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
