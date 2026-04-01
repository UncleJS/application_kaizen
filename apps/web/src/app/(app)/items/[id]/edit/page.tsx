'use client'

import { useState, useEffect, FormEvent } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { useQuery, useMutation } from '@/hooks/use-api'
import { api } from '@/lib/api'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button }   from '@/components/ui/button'
import { Input }    from '@/components/ui/input'
import { Label }    from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select'
import { ArrowLeft } from 'lucide-react'

export default function EditItemPage() {
  const { id } = useParams<{ id: string }>()
  const router = useRouter()

  const { status, data } = useQuery(() => api.items.get(Number(id)), [id])

  const { data: typesData }    = useQuery(() => api.lookups.itemTypes(),         [])
  const { data: catsData }     = useQuery(() => api.lookups.categories(),        [])
  const { data: statusData }   = useQuery(() => api.lookups.statuses('item'),    [])
  const { data: priorityData } = useQuery(() => api.lookups.priorities(),        [])
  const { data: impactData }   = useQuery(() => api.lookups.impacts(),           [])
  const { data: usersData }    = useQuery(() => api.lookups.users(),             [])

  const types      = (typesData    as any)?.data ?? []
  const categories = (catsData     as any)?.data ?? []
  const statuses   = (statusData   as any)?.data ?? []
  const priorities = (priorityData as any)?.data ?? []
  const impacts    = (impactData   as any)?.data ?? []
  const users      = (usersData    as any)?.data ?? []

  const { mutate, pending, error } = useMutation(
    (body: unknown) => api.items.update(Number(id), body),
  )

  const [form, setForm] = useState({
    title:       '',
    description: '',
    itemTypeId:  '',
    categoryId:  '',
    statusId:    '',
    priorityId:  '',
    impactId:    '',
    dueDate:     '',
    assignedTo:  '',
  })

  // Pre-populate form once item data arrives
  useEffect(() => {
    const item = (data as any)?.data
    if (!item) return
    setForm({
      title:       item.title       ?? '',
      description: item.description ?? '',
      itemTypeId:  String(item.itemTypeId  ?? ''),
      categoryId:  String(item.categoryId  ?? ''),
      statusId:    String(item.statusId    ?? ''),
      priorityId:  String(item.priorityId  ?? ''),
      impactId:    String(item.impactId    ?? ''),
      dueDate:     item.dueDate ? item.dueDate.slice(0, 10) : '',
      assignedTo:  String(item.assignedTo  ?? ''),
    })
  }, [data])

  const set = (key: string, val: string) => setForm(f => ({ ...f, [key]: val }))

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    const body: Record<string, unknown> = { ...form }
    for (const k of ['itemTypeId','categoryId','statusId','priorityId','impactId','assignedTo']) {
      if (body[k]) body[k] = Number(body[k])
      else delete body[k]
    }
    if (!body.dueDate) delete body.dueDate
    const result = await mutate(body) as any
    if (result) router.push(`/items/${id}`)
  }

  if (status === 'loading' || status === 'idle') {
    return <div className="text-sm text-muted-foreground">Loading…</div>
  }
  if (status === 'error') {
    return <div className="text-sm text-destructive">Could not load item.</div>
  }

  return (
    <div className="max-w-xl space-y-4">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="sm" onClick={() => router.back()}>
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
                    {types.map((t: any) => <SelectItem key={t.id} value={String(t.id)}>{t.label}</SelectItem>)}
                  </SelectContent>
                </Select>
              </Field>
              <Field label="Category">
                <Select value={form.categoryId} onValueChange={v => set('categoryId', v)}>
                  <SelectTrigger><SelectValue placeholder="Select…" /></SelectTrigger>
                  <SelectContent>
                    {categories.map((c: any) => <SelectItem key={c.id} value={String(c.id)}>{c.label}</SelectItem>)}
                  </SelectContent>
                </Select>
              </Field>
              <Field label="Status *">
                <Select value={form.statusId} onValueChange={v => set('statusId', v)}>
                  <SelectTrigger><SelectValue placeholder="Select…" /></SelectTrigger>
                  <SelectContent>
                    {statuses.map((s: any) => <SelectItem key={s.id} value={String(s.id)}>{s.label}</SelectItem>)}
                  </SelectContent>
                </Select>
              </Field>
              <Field label="Priority">
                <Select value={form.priorityId} onValueChange={v => set('priorityId', v)}>
                  <SelectTrigger><SelectValue placeholder="Select…" /></SelectTrigger>
                  <SelectContent>
                    {priorities.map((p: any) => <SelectItem key={p.id} value={String(p.id)}>{p.label}</SelectItem>)}
                  </SelectContent>
                </Select>
              </Field>
              <Field label="Impact">
                <Select value={form.impactId} onValueChange={v => set('impactId', v)}>
                  <SelectTrigger><SelectValue placeholder="Select…" /></SelectTrigger>
                  <SelectContent>
                    {impacts.map((i: any) => <SelectItem key={i.id} value={String(i.id)}>{i.label}</SelectItem>)}
                  </SelectContent>
                </Select>
              </Field>
              <Field label="Due date">
                <Input
                  type="date"
                  value={form.dueDate}
                  onChange={e => set('dueDate', e.target.value)}
                  placeholder="yyyy-mm-dd"
                  pattern="\d{4}-\d{2}-\d{2}"
                />
              </Field>
            </div>
            <Field label="Assigned To *">
              <Select value={form.assignedTo} onValueChange={v => set('assignedTo', v)}>
                <SelectTrigger><SelectValue placeholder="Select user…" /></SelectTrigger>
                <SelectContent>
                  {users.map((u: any) => (
                    <SelectItem key={u.id} value={String(u.id)}>
                      {u.firstName} {u.lastName}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>

            {error && <p className="text-sm text-destructive">{error}</p>}

            <div className="flex gap-2 pt-1">
              <Button type="submit" disabled={pending}>
                {pending ? 'Saving…' : 'Save changes'}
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
