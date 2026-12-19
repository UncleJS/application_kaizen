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
import { A3_INITIAL_STATUSES } from '@kaizen/shared'


export default function NewA3Page() {
  const router = useNavigate()

  const statusQ  = useQuery(() => api.lookups.statuses('a3'),  [])
  const usersQ   = useQuery(() => api.lookups.users(),         [])
  const itemsQ   = useQuery(() => listAllItems(),          [])

  const statuses = unwrapList(statusQ.data)
  // A new A3 starts as Draft or In Review; approval is a manager sign-off later.
  const initialStatuses = statuses.filter((s: Record<string, unknown>) => A3_INITIAL_STATUSES.includes(String(s.code ?? '')))
  const users    = unwrapList(usersQ.data )
  const items    = unwrapList(itemsQ.data )

  const gate = lookupGate({ statuses: statusQ, users: usersQ, items: itemsQ })

  const { mutate, pending, error, setError } = useMutation((body: unknown) => api.a3.create(body))

  const [form, setForm] = useState({
    title:              '',
    statusId:           '',
    assignedTo:         '',
    itemId:             '',
    background:         '',
    currentState:       '',
    goal:               '',
    rootCauseSummary:   '',
    countermeasures:    '',
    implementationPlan: '',
    results:            '',
    followUp:           '',
  })

  const set = (key: string, val: string) => setForm(f => ({ ...f, [key]: val }))
  const draftStatusId = String(initialStatuses.find((s: Record<string, unknown>) => s.code === 'draft')?.id ?? '')
  const statusId = form.statusId || draftStatusId

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()

    if (!form.assignedTo) {
      setError('Please select an owner.')
      return
    }

    const body: Record<string, unknown> = {
      title:      form.title,
      assignedTo: Number(form.assignedTo),
    }
    // Omitted, the API starts the report as Draft.
    if (statusId) body.statusId = Number(statusId)
    if (form.itemId)             body.itemId             = Number(form.itemId)
    if (form.background)         body.background         = form.background
    if (form.currentState)       body.currentState       = form.currentState
    if (form.goal)               body.goal               = form.goal
    if (form.rootCauseSummary)   body.rootCauseSummary   = form.rootCauseSummary
    if (form.countermeasures)    body.countermeasures    = form.countermeasures
    if (form.implementationPlan) body.implementationPlan = form.implementationPlan
    if (form.results)            body.results            = form.results
    if (form.followUp)           body.followUp           = form.followUp

    const result = await mutate(body)
    const created = unwrapRecord(result)
    if (created?.id) {
      router(`/a3/${created.id}`)
    }
  }

  if (gate) return gate

  return (
    <div className="max-w-2xl space-y-4">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="sm" onClick={() => router(-1)}>
          <ArrowLeft className="h-4 w-4 mr-1" /> Back
        </Button>
        <h1 className="text-xl font-semibold">New A3 Report</h1>
      </div>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm">A3 details</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <MissingLookups lists={{ statuses, users }} />

            <Field label="Title *">
              <Input
                required
                placeholder="A3 report title…"
                value={form.title}
                onChange={e => set('title', e.target.value)}
                minLength={3}
              />
            </Field>

            <div className="grid grid-cols-2 gap-4">
              <Field label="Status *">
                <Select value={statusId} onValueChange={v => set('statusId', v)}>
                  <SelectTrigger><SelectValue placeholder="Select…" /></SelectTrigger>
                  <SelectContent>
                    {initialStatuses.map((s: Record<string, unknown>) => (
                      <SelectItem key={String(s.id ?? "")} value={String(s.id)}>{String(s.label ?? "")}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>

              <Field label="Owner *">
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

            <Field label="Linked Item (optional)">
              <Select value={form.itemId} onValueChange={v => set('itemId', v)}>
                <SelectTrigger><SelectValue placeholder="None" /></SelectTrigger>
                <SelectContent>
                  {items.map((item: Record<string, unknown>) => (
                    <SelectItem key={String(item.id ?? "")} value={String(item.id)}>
                      #{String(item.refNumber ?? item.id ?? '')} {String(item.title ?? "").slice(0, 50)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>

            {/* A3 sections */}
            <div className="pt-2 border-t border-border">
              <p className="text-xs text-foreground mb-3">
                A3 sections — fill in what you know now, edit the rest after creation.
              </p>
              <div className="space-y-4">
                <Field label="Background">
                  <Textarea rows={2} placeholder="Context and reason for this A3…" value={form.background} onChange={e => set('background', e.target.value)} />
                </Field>
                <Field label="Current State">
                  <Textarea rows={2} placeholder="What is the situation today?" value={form.currentState} onChange={e => set('currentState', e.target.value)} />
                </Field>
                <Field label="Goal / Target Condition">
                  <Textarea rows={2} placeholder="What does success look like?" value={form.goal} onChange={e => set('goal', e.target.value)} />
                </Field>
                <Field label="Root Cause Summary">
                  <Textarea rows={2} placeholder="Key root causes identified…" value={form.rootCauseSummary} onChange={e => set('rootCauseSummary', e.target.value)} />
                </Field>
                <Field label="Countermeasures">
                  <Textarea rows={2} placeholder="Proposed countermeasures…" value={form.countermeasures} onChange={e => set('countermeasures', e.target.value)} />
                </Field>
                <Field label="Implementation Plan">
                  <Textarea rows={2} placeholder="Who does what by when…" value={form.implementationPlan} onChange={e => set('implementationPlan', e.target.value)} />
                </Field>
              </div>
            </div>

            {error && <p className="text-sm text-destructive">{error}</p>}

            <div className="flex gap-2 pt-1">
              <Button type="submit" disabled={pending || !form.assignedTo}>
                {pending ? 'Creating…' : 'Create A3'}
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
