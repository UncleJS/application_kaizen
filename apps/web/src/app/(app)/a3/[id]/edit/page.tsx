'use client'

import { useState, useEffect, FormEvent } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { useQuery, useMutation } from '@/hooks/use-api'
import { api, unwrapList, type ApiList, unwrapRecord} from '@/lib/api'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button }   from '@/components/ui/button'
import { Input }    from '@/components/ui/input'
import { Label }    from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select'
import { ArrowLeft } from 'lucide-react'

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label>{label}</Label>
      {children}
    </div>
  )
}

export default function EditA3Page() {
  const id = useParams<{ id: string }>()?.id
  const router = useRouter()

  const { status, data } = useQuery(() => api.a3.get(Number(id)), [id])

  const { data: statusData }  = useQuery(() => api.lookups.statuses('a3'), [])
  const { data: usersData }   = useQuery(() => api.lookups.users(),        [])
  const { data: itemsData }   = useQuery(() => api.items.list({}),         [])

  const statuses = unwrapList(statusData)
  const users    = unwrapList(usersData )
  const items    = unwrapList(itemsData )

  const lookupsReady = statuses.length > 0 && users.length > 0

  const { mutate, pending, error } = useMutation(
    (body: unknown) => api.a3.update(Number(id), body),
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
    if (!a3) return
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
    }
    if (form.statusId)           body.statusId           = Number(form.statusId)
    if (form.assignedTo)         body.assignedTo         = Number(form.assignedTo)
    if (form.itemId)             body.itemId             = Number(form.itemId)
    if (form.background)         body.background         = form.background
    if (form.currentState)       body.currentState       = form.currentState
    if (form.goal)               body.goal               = form.goal
    if (form.rootCauseSummary)   body.rootCauseSummary   = form.rootCauseSummary
    if (form.countermeasures)    body.countermeasures    = form.countermeasures
    if (form.implementationPlan) body.implementationPlan = form.implementationPlan
    if (form.results)            body.results            = form.results
    if (form.followUp)           body.followUp           = form.followUp

    const result = await mutate(body) as ApiList
    if (result) {
      router.refresh()
      router.push(`/a3/${id}`)
    }
  }

  if (status === 'loading' || status === 'idle') {
    return <div className="text-sm text-foreground">Loading…</div>
  }
  if (status === 'error') {
    return <div className="text-sm text-destructive">Could not load A3 report.</div>
  }
  if (!lookupsReady) {
    return <div className="text-sm text-foreground">Loading options…</div>
  }

  return (
    <div className="max-w-2xl space-y-4">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="sm" onClick={() => router.back()}>
          <ArrowLeft className="h-4 w-4 mr-1" /> Back
        </Button>
        <h1 className="text-xl font-semibold">Edit A3 Report</h1>
      </div>

      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-sm">A3 details</CardTitle></CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">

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
                    {statuses.map((s: Record<string, unknown>) => (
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
