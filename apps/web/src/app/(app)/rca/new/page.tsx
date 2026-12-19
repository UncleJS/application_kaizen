import { useState, FormEvent } from 'react'
import { useQuery, useMutation } from '@/hooks/use-api'
import { api, listAllItems, unwrapList, unwrapRecord } from '@/lib/api'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button }   from '@/components/ui/button'
import { Input }    from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select'
import { ArrowLeft } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { Field } from '@/components/shared/field'
import { lookupGate, MissingLookups } from '@/app/(app)/items/lookup-gate'
import { RCA_INITIAL_STATUSES } from '@kaizen/shared'


export default function NewRcaPage() {
  const router = useNavigate()

  const itemsQ   = useQuery(() => listAllItems(),            [])
  const methodsQ = useQuery(() => api.lookups.rcaMethods(),      [])
  const statusQ  = useQuery(() => api.lookups.statuses('rca'),   [])
  const usersQ   = useQuery(() => api.lookups.users(),           [])

  const items   = unwrapList(itemsQ.data  )
  const methods = unwrapList(methodsQ.data)
  const statuses = unwrapList(statusQ.data)
  // A new RCA always starts as Draft; review and approval come later on Edit.
  const initialStatuses = statuses.filter((s: Record<string, unknown>) => RCA_INITIAL_STATUSES.includes(String(s.code ?? '')))
  const users   = unwrapList(usersQ.data  )

  const gate = lookupGate({ items: itemsQ, 'RCA methods': methodsQ, statuses: statusQ, users: usersQ })

  const { mutate, pending, error, setError } = useMutation((body: unknown) => api.rca.create(body))

  const [form, setForm] = useState({
    itemId:           '',
    name:             '',
    problemStatement: '',
    methodId:         '',
    statusId:         '',
    assignedTo:       '',
    notes:            '',
  })

  const set = (key: string, val: string) => setForm(f => ({ ...f, [key]: val }))
  const draftStatusId = String(initialStatuses.find((s: Record<string, unknown>) => s.code === 'draft')?.id ?? '')
  const statusId = form.statusId || draftStatusId

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()

    if (!form.itemId) {
      setError('Please select a linked item.')
      return
    }
    if (!form.methodId) {
      setError('Please select an RCA method.')
      return
    }
    if (!form.name || form.name.trim().length < 3) {
      setError('Please enter a name (at least 3 characters).')
      return
    }
    if (!form.assignedTo) {
      setError('Please select a lead analyst.')
      return
    }

    const body: Record<string, unknown> = {
      itemId:           Number(form.itemId),
      name:             form.name.trim(),
      problemStatement: form.problemStatement,
      methodId:         Number(form.methodId),
      assignedTo:       Number(form.assignedTo),
    }
    // Omitted, the API starts the RCA as Draft.
    if (statusId) body.statusId = Number(statusId)
    if (form.notes) body.notes = form.notes

    const result = await mutate(body)
    const created = unwrapRecord(result)
    if (created?.id) {
      router(`/rca/${created.id}`)
    }
  }

  if (gate) return gate

  return (
    <div className="max-w-xl space-y-4">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="sm" onClick={() => router(-1)}>
          <ArrowLeft className="h-4 w-4 mr-1" /> Back
        </Button>
        <h1 className="text-xl font-semibold">New Root Cause Analysis</h1>
      </div>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm">RCA details</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <MissingLookups lists={{ items, 'RCA methods': methods, statuses, users }} />

            <Field label="Linked Item *">
              <Select value={form.itemId} onValueChange={v => set('itemId', v)}>
                <SelectTrigger><SelectValue placeholder="Select item…" /></SelectTrigger>
                <SelectContent>
                  {items.map((item: Record<string, unknown>) => (
                    <SelectItem key={String(item.id ?? "")} value={String(item.id)}>
                      #{String(item.refNumber ?? item.id ?? '')} {String(item.title ?? "").slice(0, 50)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>

            <Field label="Name *">
              <Input
                required
                minLength={3}
                maxLength={160}
                placeholder="Short RCA name…"
                value={form.name}
                onChange={e => set('name', e.target.value)}
              />
            </Field>

            <Field label="Problem Statement *">
              <Textarea
                required
                rows={4}
                placeholder="Describe the problem clearly — what happened, when, where, what impact…"
                value={form.problemStatement}
                onChange={e => set('problemStatement', e.target.value)}
                minLength={10}
              />
            </Field>

            <div className="grid grid-cols-2 gap-4">
              <Field label="RCA Method *">
                <Select value={form.methodId} onValueChange={v => set('methodId', v)}>
                  <SelectTrigger><SelectValue placeholder="Select method…" /></SelectTrigger>
                  <SelectContent>
                    {methods.map((m: Record<string, unknown>) => (
                      <SelectItem key={String(m.id ?? "")} value={String(m.id)}>{String(m.label ?? "")}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>

              <Field label="Status *">
                <Select value={statusId} onValueChange={v => set('statusId', v)} disabled={initialStatuses.length <= 1}>
                  <SelectTrigger><SelectValue placeholder="Draft" /></SelectTrigger>
                  <SelectContent>
                    {initialStatuses.map((s: Record<string, unknown>) => (
                      <SelectItem key={String(s.id ?? "")} value={String(s.id)}>{String(s.label ?? "")}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
            </div>

            <Field label="Lead Analyst *">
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
                placeholder="Optional notes…"
                value={form.notes}
                onChange={e => set('notes', e.target.value)}
              />
            </Field>

            {error && <p className="text-sm text-destructive">{error}</p>}

            <div className="flex gap-2 pt-1">
              <Button type="submit" disabled={pending || !form.assignedTo || form.name.trim().length < 3}>
                {pending ? 'Creating…' : 'Create RCA'}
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
