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
import { RCA_MANAGER_STATUSES, RCA_STATUS_TRANSITIONS } from '@kaizen/shared'
import { useAuth } from '@/lib/auth-context'
import { hasRole } from '@/lib/utils'


export default function EditRcaPage() {
  const id = useParams().id
  const router = useNavigate()

  const { status, data, refetch } = useQuery(() => api.rca.get(Number(id)), [id])

  const itemsQ   = useQuery(() => listAllItems(),            [])
  const methodsQ = useQuery(() => api.lookups.rcaMethods(),      [])
  const statusQ  = useQuery(() => api.lookups.statuses('rca'),   [])
  const usersQ   = useQuery(() => api.lookups.users(),           [])

  const items    = unwrapList(itemsQ.data  )
  const methods  = unwrapList(methodsQ.data)
  const statuses = unwrapList(statusQ.data )
  const users    = unwrapList(usersQ.data  )

  const gate = lookupGate({ items: itemsQ, 'RCA methods': methodsQ, statuses: statusQ, users: usersQ })

  const version = useRecordVersion(unwrapRecord(data))
  // Offer the saved status plus the moves the API allows from it. Only a
  // manager can move an RCA into Approved or Closed (the API enforces this too).
  const auth = useAuth()
  const canApprove = auth.status === 'authenticated' ? hasRole(auth.user.roleCode, 'manager') : false
  const savedStatusId = String(unwrapRecord(data).statusId ?? '')
  const statusOptions = statusChoices(statuses, savedStatusId, canApprove)

  const { mutate, pending, error, setError } = useMutation(
    (body: Record<string, unknown>) => api.rca.update(Number(id), version.withVersion(body)),
    { onError: version.onError },
  )

  const [form, setForm] = useState({
    itemId:           '',
    name:             '',
    problemStatement: '',
    methodId:         '',
    statusId:         '',
    assignedTo:       '',
    notes:            '',
  })

  useEffect(() => {
    const rca = unwrapRecord(data)
    if (Object.keys(rca).length === 0) return
    setForm({
      itemId:           String(rca.itemId           ?? ''),
      name:             String(rca.name             ?? ''),
      problemStatement:  String(rca.problemStatement ?? ''),
      methodId:         String(rca.methodId         ?? ''),
      statusId:         String(rca.statusId         ?? ''),
      assignedTo:       String(rca.assignedTo       ?? ''),
      notes:  String(rca.notes ?? ''),
    })
  }, [data])

  const set = (key: string, val: string) => setForm(f => ({ ...f, [key]: val }))

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!form.name || form.name.trim().length < 3) {
      setError('Please enter a name (at least 3 characters).')
      return
    }
    const body: Record<string, unknown> = {
      name:             form.name.trim(),
      problemStatement: form.problemStatement,
    }
    if (form.itemId)     body.itemId     = Number(form.itemId)
    if (form.methodId)   body.methodId   = Number(form.methodId)
    if (form.statusId)   body.statusId   = Number(form.statusId)
    if (form.assignedTo) body.assignedTo = Number(form.assignedTo)
    body.notes = form.notes

    const result = await mutate(body)
    if (result) {
      version.accept(result)
      router(`/rca/${id}`)
    }
  }

  if (status === 'loading' || status === 'idle') {
    return <div className="text-sm text-foreground">Loading…</div>
  }
  if (status === 'error') {
    return <div className="text-sm text-destructive">Could not load RCA.</div>
  }
  if (gate) return gate

  return (
    <div className="max-w-xl space-y-4">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="sm" onClick={() => router(-1)}>
          <ArrowLeft className="h-4 w-4 mr-1" /> Back
        </Button>
        <h1 className="text-xl font-semibold">Edit RCA</h1>
      </div>

      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-sm">RCA details</CardTitle></CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <StaleWriteBanner stale={version.stale} onReload={refetch} noun="RCA" />
            <MissingLookups lists={{ 'RCA methods': methods, statuses, users }} />

            <Field label="Linked Item">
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
                value={form.name}
                onChange={e => set('name', e.target.value)}
              />
            </Field>

            <Field label="Problem Statement *">
              <Textarea
                required
                rows={4}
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
                <Select value={form.statusId} onValueChange={v => set('statusId', v)}>
                  <SelectTrigger><SelectValue placeholder="Select…" /></SelectTrigger>
                  <SelectContent>
                    {statusOptions.map((s: Record<string, unknown>) => (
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
                value={form.notes}
                onChange={e => set('notes', e.target.value)}
              />
            </Field>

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

function statusChoices(statuses: Record<string, unknown>[], currentStatusId: string, canApprove: boolean) {
  const current = statuses.find((s) => String(s.id) === currentStatusId)
  const currentCode = String(current?.code ?? '')
  if (!currentCode) {
    return statuses.filter((s) => String(s.id) === currentStatusId)
  }
  const moves = (RCA_STATUS_TRANSITIONS[currentCode] ?? [])
    .filter((code) => canApprove || !RCA_MANAGER_STATUSES.includes(code))
  const allowed = new Set([currentCode, ...moves])
  return statuses.filter((s) => allowed.has(String(s.code ?? '')))
}
