import { useState, FormEvent } from 'react'
import { useQuery, useMutation } from '@/hooks/use-api'
import { api, listAllItems, unwrapList, unwrapRecord } from '@/lib/api'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button }   from '@/components/ui/button'
import { Input }    from '@/components/ui/input'
import { DateOnlyInput } from '@/components/ui/date-only-input'
import { Textarea } from '@/components/ui/textarea'
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select'
import { ArrowLeft } from 'lucide-react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { ACTION_INITIAL_STATUS } from '@kaizen/shared'
import { Field } from '@/components/shared/field'
import { lookupGate, MissingLookups } from '@/app/(app)/items/lookup-gate'

export default function NewActionPage() {
  const router = useNavigate()
  // "Add action" on an item detail page links here with ?itemId=<id>.
  const [searchParams] = useSearchParams()
  const presetItemId = (() => {
    const n = Number(searchParams.get('itemId'))
    return Number.isInteger(n) && n > 0 ? String(n) : ''
  })()

  const statusQ   = useQuery(() => api.lookups.statuses('action'), [])
  const priorityQ = useQuery(() => api.lookups.priorities(),       [])
  const usersQ    = useQuery(() => api.lookups.users(),            [])
  const itemsQ    = useQuery(() => listAllItems(),             [])

  const statuses   = unwrapList(statusQ.data  )
  const priorities = unwrapList(priorityQ.data)
  const users      = unwrapList(usersQ.data   )
  const items      = unwrapList(itemsQ.data   )
  // A new action always starts as Not Started; the status changes after it is saved.
  const initialStatuses = statuses.filter((s: Record<string, unknown>) => s.code === ACTION_INITIAL_STATUS)
  const initialStatusId = initialStatuses[0] ? String(initialStatuses[0].id) : ''

  const gate = lookupGate({ statuses: statusQ, priorities: priorityQ, users: usersQ, items: itemsQ })

  const { mutate, pending, error, setError } = useMutation(
    (body: unknown) => api.actions.create(body),
  )

  const [form, setForm] = useState({
    title:       '',
    description: '',
    itemId:      presetItemId,
    statusId:    '',
    priorityId:  '',
    dueDate:     '',
    assignedTo:  '',
  })

  const set = (key: string, val: string) => setForm(f => ({ ...f, [key]: val }))

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()

    if (!form.itemId) {
      setError('Please select a linked item — actions must be linked to an item.')
      return
    }
    const statusId = form.statusId || initialStatusId
    if (!statusId) {
      setError('Please select a status.')
      return
    }
    if (!form.assignedTo) {
      setError('Please select an assignee.')
      return
    }

    const body: Record<string, unknown> = {
      title:      form.title,
      itemId:     Number(form.itemId),
      statusId:   Number(statusId),
      assignedTo: Number(form.assignedTo),
    }
    if (form.description) body.description = form.description
    if (form.priorityId)  body.priorityId  = Number(form.priorityId)
    if (form.dueDate)     body.dueDate     = form.dueDate

    const result = await mutate(body)
    const created = unwrapRecord(result)
    if (created?.id) {
      router(`/actions/${created.id}`)
    }
  }

  if (gate) return gate

  return (
    <div className="max-w-xl space-y-4">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="sm" onClick={() => router(-1)}>
          <ArrowLeft className="h-4 w-4 mr-1" /> Back
        </Button>
        <h1 className="text-xl font-semibold">New Action</h1>
      </div>

      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-sm">Action details</CardTitle></CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <MissingLookups
              lists={{ statuses, users, items }}
              hint="Ask an admin to add statuses and users; actions must link to an existing item."
            />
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
                        {item.refNumber ? String(item.refNumber) : `#${String(item.id ?? "")}`} {String(item.title ?? "").slice(0, 40)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field label="Status *">
                <Select value={form.statusId || initialStatusId} onValueChange={v => set('statusId', v)}>
                  <SelectTrigger><SelectValue placeholder="Select…" /></SelectTrigger>
                  <SelectContent>
                    {initialStatuses.map((s: Record<string, unknown>) => (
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
              <Button type="button" variant="outline" onClick={() => router(-1)}>Cancel</Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}

