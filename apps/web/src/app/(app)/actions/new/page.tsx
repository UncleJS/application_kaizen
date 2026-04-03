'use client'

import { useState, FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { useQuery, useMutation } from '@/hooks/use-api'
import { api, unwrapList } from '@/lib/api'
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

export default function NewActionPage() {
  const router = useRouter()

  const { data: statusData }   = useQuery(() => api.lookups.statuses('action'), [])
  const { data: priorityData } = useQuery(() => api.lookups.priorities(),       [])
  const { data: usersData }    = useQuery(() => api.lookups.users(),            [])
  const { data: itemsData }    = useQuery(() => api.items.list({}),             [])

  const statuses   = unwrapList(statusData  )
  const priorities = unwrapList(priorityData)
  const users      = unwrapList(usersData   )
  const items      = unwrapList(itemsData   )

  const lookupsReady = statuses.length > 0 && users.length > 0

  const { mutate, pending, error } = useMutation(
    (body: unknown) => api.actions.create(body),
  )

  const [form, setForm] = useState({
    title:       '',
    description: '',
    itemId:      '',
    statusId:    '',
    priorityId:  '',
    dueDate:     '',
    assignedTo:  '',
  })

  const set = (key: string, val: string) => setForm(f => ({ ...f, [key]: val }))

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()

    if (!form.itemId) {
      alert('Please select a linked item — actions must be linked to an item.')
      return
    }
    if (!form.statusId) {
      alert('Please select a status.')
      return
    }
    if (!form.assignedTo) {
      alert('Please select an assignee.')
      return
    }

    const body: Record<string, unknown> = {
      title:      form.title,
      itemId:     Number(form.itemId),
      statusId:   Number(form.statusId),
      assignedTo: Number(form.assignedTo),
    }
    if (form.description) body.description = form.description
    if (form.priorityId)  body.priorityId  = Number(form.priorityId)
    if (form.dueDate)     body.dueDate     = form.dueDate

    const result = await mutate(body)
    const created = (result as unknown as { data: Record<string, unknown> })?.data
    if (created?.id) {
      router.push(`/actions/${created.id}`)
    }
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
        <h1 className="text-xl font-semibold">New Action</h1>
      </div>

      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-sm">Action details</CardTitle></CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <Field label="Title *">
              <Input
                required
                placeholder="Describe the action clearly…"
                value={form.title}
                onChange={e => set('title', e.target.value)}
              />
            </Field>
            <Field label="Description">
              <Textarea
                rows={3}
                placeholder="Additional context or acceptance criteria…"
                value={form.description}
                onChange={e => set('description', e.target.value)}
              />
            </Field>

            <div className="grid grid-cols-2 gap-4">
              <Field label="Linked Item *">
                <Select value={form.itemId} onValueChange={v => set('itemId', v)}>
                  <SelectTrigger><SelectValue placeholder="Select item…" /></SelectTrigger>
                  <SelectContent>
                    {items.map((item: Record<string, unknown>) => (
                      <SelectItem key={String(item.id ?? "")} value={String(item.id)}>
                        #{String(item.id ?? "")} {String(item.title ?? "").slice(0, 40)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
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
            </div>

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

            <div className="flex gap-2 pt-1">
              <Button type="submit" disabled={pending}>
                {pending ? 'Creating…' : 'Create action'}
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
