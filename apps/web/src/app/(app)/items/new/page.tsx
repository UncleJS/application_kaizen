'use client'

import { useState, FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { useQuery, useMutation } from '@/hooks/use-api'
import { api, unwrapList, type ApiList } from '@/lib/api'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button }   from '@/components/ui/button'
import { Input }    from '@/components/ui/input'
import { DateOnlyInput } from '@/components/ui/date-only-input'
import { Label }    from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select'

export default function NewItemPage() {
  const router = useRouter()

  const { data: typesData }    = useQuery(() => api.lookups.itemTypes(),         [])
  const { data: catsData }     = useQuery(() => api.lookups.categories(),        [])
  const { data: statusData }   = useQuery(() => api.lookups.statuses('item'),    [])
  const { data: priorityData } = useQuery(() => api.lookups.priorities(),        [])
  const { data: impactData }   = useQuery(() => api.lookups.impacts(),           [])
  const { data: usersData }    = useQuery(() => api.lookups.users(),             [])

  const types      = unwrapList(typesData   )
  const categories = unwrapList(catsData    )
  const statuses   = unwrapList(statusData  )
  const priorities = unwrapList(priorityData)
  const impacts    = unwrapList(impactData  )
  const users      = unwrapList(usersData   )

  const { mutate, pending, error } = useMutation((body: unknown) => api.items.create(body))

  const [form, setForm] = useState({
    title:          '',
    description:    '',
    itemTypeId:     '',
    categoryId:     '',
    statusId:       '',
    priorityId:     '',
    impactId:       '',
    dueDate:        '',
    assignedToId:   '',
  })

  const set = (key: string, val: string) => setForm(f => ({ ...f, [key]: val }))

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    const body: Record<string, unknown> = { ...form }
    // Convert IDs to numbers, strip empties
    for (const k of ['itemTypeId','categoryId','statusId','priorityId','impactId','assignedToId']) {
      if (body[k]) body[k] = Number(body[k])
      else delete body[k]
    }
    if (!body.dueDate) delete body.dueDate
    // Rename assignedToId → assignedTo to match API schema
    if (body.assignedToId !== undefined) {
      body.assignedTo = body.assignedToId
      delete body.assignedToId
    }
    const result = await mutate(body) as ApiList
    if (result) router.push(`/items/${(result as unknown as { data: Record<string, unknown> }).data.id ?? ''}`)
  }

  return (
    <div className="max-w-xl space-y-4">
      <h1 className="text-xl font-semibold">New Item</h1>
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
                <Select onValueChange={v => set('statusId', v)}>
                  <SelectTrigger><SelectValue placeholder="Select…" /></SelectTrigger>
                  <SelectContent>
                    {statuses.map((s: Record<string, unknown>) => <SelectItem key={String(s.id ?? "")} value={String(s.id)}>{String(s.label ?? "")}</SelectItem>)}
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
              <Field label="Due date">
                <DateOnlyInput
                  value={form.dueDate}
                  onChange={v => set('dueDate', v)}
                />
              </Field>
            </div>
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
              <Button type="button" variant="outline" onClick={() => router.back()}>
                Cancel
              </Button>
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
