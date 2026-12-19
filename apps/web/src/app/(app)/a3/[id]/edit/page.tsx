import { useState, useEffect, FormEvent } from 'react'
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
import { useNavigate, useParams } from 'react-router-dom'
import { Field } from '@/components/shared/field'
import { useRecordVersion } from '@/hooks/use-record-version'
import { StaleWriteBanner } from '@/components/shared/stale-write-banner'
import { lookupGate, MissingLookups } from '@/app/(app)/items/lookup-gate'
import { useAuth } from '@/lib/auth-context'
import { hasRole } from '@/lib/utils'
import { A3_MANAGER_STATUSES } from '@kaizen/shared'


export default function EditA3Page() {
  const id = useParams().id
  const router = useNavigate()

  const { status, data, refetch } = useQuery(() => api.a3.get(Number(id)), [id])

  const statusQ  = useQuery(() => api.lookups.statuses('a3'), [])
  const usersQ   = useQuery(() => api.lookups.users(),        [])
  const itemsQ   = useQuery(() => listAllItems(),         [])

  const statuses = unwrapList(statusQ.data)

  // Only a manager can move a report into Approved or Closed (the API enforces this too).
  const auth = useAuth()
  const canApprove = auth.status === 'authenticated' ? hasRole(auth.user.roleCode, 'manager') : false
  const savedStatusId = String(unwrapRecord(data).statusId ?? '')
  const statusOptions = canApprove
    ? statuses
    : statuses.filter((s: Record<string, unknown>) =>
        !A3_MANAGER_STATUSES.includes(String(s.code ?? '')) || String(s.id) === savedStatusId)
  const users    = unwrapList(usersQ.data )
  const items    = unwrapList(itemsQ.data )

  const gate = lookupGate({ statuses: statusQ, users: usersQ, items: itemsQ })

  const version = useRecordVersion(unwrapRecord(data))
  const { mutate, pending, error } = useMutation(
    (body: Record<string, unknown>) => api.a3.update(Number(id), version.withVersion(body)),
    { onError: version.onError },
  )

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

  useEffect(() => {
    const a3 = unwrapRecord(data)
    if (Object.keys(a3).length === 0) return
    setForm({
      title:  String(a3.title ?? ''),
      statusId:           String(a3.statusId   ?? ''),
      assignedTo:         String(a3.assignedTo ?? ''),
      itemId:             String(a3.itemId     ?? ''),
      background:  String(a3.background ?? ''),
      currentState:  String(a3.currentState ?? ''),
      goal:  String(a3.goal ?? ''),
      rootCauseSummary:  String(a3.rootCauseSummary ?? ''),
      countermeasures:  String(a3.countermeasures ?? ''),
      implementationPlan:  String(a3.implementationPlan ?? ''),
      results:  String(a3.results ?? ''),
      followUp:  String(a3.followUp ?? ''),
    })
  }, [data])

  const set = (key: string, val: string) => setForm(f => ({ ...f, [key]: val }))

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    const body: Record<string, unknown> = {
      title: form.title,
      background: form.background,
      currentState: form.currentState,
      goal: form.goal,
      rootCauseSummary: form.rootCauseSummary,
      countermeasures: form.countermeasures,
      implementationPlan: form.implementationPlan,
      results: form.results,
      followUp: form.followUp,
    }
    if (form.statusId)   body.statusId   = Number(form.statusId)
    if (form.assignedTo) body.assignedTo = Number(form.assignedTo)
    if (form.itemId)     body.itemId     = Number(form.itemId)

    const result = await mutate(body)
    if (result) {
      version.accept(result)
      router(`/a3/${id}`)
    }
  }

  if (status === 'loading' || status === 'idle') {
    return <div className="text-sm text-foreground">Loading…</div>
  }
  if (status === 'error') {
    return <div className="text-sm text-destructive">Could not load A3 report.</div>
  }
  if (gate) return gate

  return (
    <div className="max-w-2xl space-y-4">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="sm" onClick={() => router(-1)}>
          <ArrowLeft className="h-4 w-4 mr-1" /> Back
        </Button>
        <h1 className="text-xl font-semibold">Edit A3 Report</h1>
      </div>

      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-sm">A3 details</CardTitle></CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <StaleWriteBanner stale={version.stale} onReload={refetch} noun="A3 report" />
            <MissingLookups lists={{ statuses, users }} />

            <Field label="Title *">
              <Input
                required
                value={form.title}
                onChange={e => set('title', e.target.value)}
                minLength={3}
              />
            </Field>

            <div className="grid grid-cols-2 gap-4">
              <Field label="Status *">
                <Select value={form.statusId} onValueChange={v => set('statusId', v)}>
                  <SelectTrigger><SelectValue placeholder="Select…" /></SelectTrigger>
                  <SelectContent>
                    {statusOptions.map((s: Record<string, unknown>) => (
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

            <div className="pt-2 border-t border-border">
              <p className="text-xs text-foreground mb-3">A3 sections</p>
              <div className="space-y-4">
                <Field label="Background">
                  <Textarea rows={2} value={form.background} onChange={e => set('background', e.target.value)} />
                </Field>
                <Field label="Current State">
                  <Textarea rows={2} value={form.currentState} onChange={e => set('currentState', e.target.value)} />
                </Field>
                <Field label="Goal / Target Condition">
                  <Textarea rows={2} value={form.goal} onChange={e => set('goal', e.target.value)} />
                </Field>
                <Field label="Root Cause Summary">
                  <Textarea rows={2} value={form.rootCauseSummary} onChange={e => set('rootCauseSummary', e.target.value)} />
                </Field>
                <Field label="Countermeasures">
                  <Textarea rows={2} value={form.countermeasures} onChange={e => set('countermeasures', e.target.value)} />
                </Field>
                <Field label="Implementation Plan">
                  <Textarea rows={2} value={form.implementationPlan} onChange={e => set('implementationPlan', e.target.value)} />
                </Field>
                <Field label="Results">
                  <Textarea rows={2} value={form.results} onChange={e => set('results', e.target.value)} />
                </Field>
                <Field label="Follow-up">
                  <Textarea rows={2} value={form.followUp} onChange={e => set('followUp', e.target.value)} />
                </Field>
              </div>
            </div>

            {error && <p className="text-sm text-destructive">{error}</p>}

            <div className="flex gap-2 pt-1">
              <Button type="submit" disabled={pending}>
                {pending ? 'Saving…' : 'Save changes'}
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
