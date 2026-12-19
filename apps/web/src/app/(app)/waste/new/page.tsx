import { useState, FormEvent } from 'react'
import { useQuery, useMutation } from '@/hooks/use-api'
import { api, listAllItems, unwrapList, unwrapRecord } from '@/lib/api'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button }   from '@/components/ui/button'
import { DateTimeInput } from '@/components/ui/datetime-input'
import { Textarea } from '@/components/ui/textarea'
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select'
import { ArrowLeft } from 'lucide-react'
import { localDateTimeToUtcIso } from '@/lib/utils'
import { useNavigate } from 'react-router-dom'
import { Field } from '@/components/shared/field'

/** Radix Select cannot hold '': this value stands for "no area". */
const NO_AREA = '__none__'

export default function NewWastePage() {
  const router = useNavigate()

  const wasteTypesQ = useQuery(() => api.lookups.wasteTypes(),       [])
  const statusQ     = useQuery(() => api.lookups.statuses('item'),   [])
  const usersQ      = useQuery(() => api.lookups.users(),            [])
  const itemsQ      = useQuery(() => listAllItems(),                 [])
  const areasQ      = useQuery(() => api.lookups.areas(),            [])
  const wasteTypesData = wasteTypesQ.data
  const statusData     = statusQ.data
  const usersData      = usersQ.data
  const itemsData      = itemsQ.data
  const lookupQueries  = [wasteTypesQ, statusQ, usersQ, itemsQ, areasQ]

  const wasteTypes = unwrapList(wasteTypesData)
  const statuses   = unwrapList(statusData    )
  const users      = unwrapList(usersData     )
  const items      = unwrapList(itemsData     )
  const areas      = unwrapList(areasQ.data   )

  const lookupsLoading = lookupQueries.some(q => q.status === 'loading' || q.status === 'idle')
  const lookupError    = lookupQueries.find(q => q.status === 'error')?.error

  const { mutate, pending, error } = useMutation((body: unknown) => api.waste.create(body))

  const [form, setForm] = useState({
    wasteTypeId:  '',
    description:  '',
    statusId:     '',
    assignedTo:   '',
    areaId:       '',
    linkedItemId: '',
    observedAt:   '',
  })

  const set = (key: string, val: string) => setForm(f => ({ ...f, [key]: val }))

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()

    if (!form.wasteTypeId) {
      alert('Please select a waste type.')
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
      wasteTypeId: Number(form.wasteTypeId),
      description: form.description,
      statusId:    Number(form.statusId),
      assignedTo:  Number(form.assignedTo),
    }
    if (form.areaId)       body.areaId       = Number(form.areaId)
    if (form.linkedItemId) body.linkedItemId  = Number(form.linkedItemId)
    if (form.observedAt) {
      const observedAt = localDateTimeToUtcIso(form.observedAt)
      if (!observedAt) {
        alert('Observed date must be yyyy-MM-dd HH:mm:ss.')
        return
      }
      body.observedAt = observedAt
    }

    const result = await mutate(body)
    const created = unwrapRecord(result)
    if (created?.id) {
      router(`/waste/${created.id}`)
    }
  }

  if (lookupsLoading) {
    return <div className="text-sm text-foreground">Loading options…</div>
  }
  if (lookupError) {
    return <div className="text-sm text-destructive">Could not load form options: {lookupError}</div>
  }
  if (wasteTypes.length === 0 || statuses.length === 0 || users.length === 0) {
    return (
      <div className="text-sm text-foreground">
        Waste types, item statuses and users must exist before you can log a waste observation. Ask an administrator to set them up.
      </div>
    )
  }

  return (
    <div className="max-w-xl space-y-4">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="sm" onClick={() => router(-1)}>
          <ArrowLeft className="h-4 w-4 mr-1" /> Back
        </Button>
        <h1 className="text-xl font-semibold">Log Waste Observation</h1>
      </div>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm">Observation details</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">

            <Field label="Waste Type *">
              <Select value={form.wasteTypeId} onValueChange={v => set('wasteTypeId', v)}>
                <SelectTrigger><SelectValue placeholder="Select type…" /></SelectTrigger>
                <SelectContent>
                  {wasteTypes.map((wt: Record<string, unknown>) => (
                    <SelectItem key={String(wt.id ?? "")} value={String(wt.id)}>
                      {String(wt.label ?? "")} {wt.threeM ? `(${wt.threeM})` : ''}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>

            <Field label="Description *">
              <Textarea
                required
                rows={4}
                placeholder="Describe what waste was observed, where, and estimated impact…"
                value={form.description}
                onChange={e => set('description', e.target.value)}
                minLength={5}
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

              <Field label="Observed Date">
                <DateTimeInput
                  value={form.observedAt}
                  onChange={v => set('observedAt', v)}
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

            <Field label="Area">
              <Select value={form.areaId || NO_AREA} onValueChange={v => set('areaId', v === NO_AREA ? '' : v)}>
                <SelectTrigger><SelectValue placeholder="No area" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={NO_AREA}>No area</SelectItem>
                  {areas.map((a: Record<string, unknown>) => (
                    <SelectItem key={String(a.id ?? "")} value={String(a.id)}>{String(a.name ?? "")}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>

            <Field label="Linked Item (optional)">
              <Select value={form.linkedItemId} onValueChange={v => set('linkedItemId', v)}>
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

            {error && <p className="text-sm text-destructive">{error}</p>}

            <div className="flex gap-2 pt-1">
              <Button type="submit" disabled={pending || !form.assignedTo}>
                {pending ? 'Saving…' : 'Log observation'}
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
