import { useState, useEffect, FormEvent } from 'react'
import { useQuery, useMutation } from '@/hooks/use-api'
import { api, listAllItems, unwrapList, unwrapRecord} from '@/lib/api'
import { localDateTimeToUtcIso, utcToLocalDateTime } from '@/lib/utils'
import { useRecordVersion } from '@/hooks/use-record-version'
import { StaleWriteBanner } from '@/components/shared/stale-write-banner'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button }   from '@/components/ui/button'
import { DateTimeInput } from '@/components/ui/datetime-input'
import { Textarea } from '@/components/ui/textarea'
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select'
import { ArrowLeft } from 'lucide-react'
import { useNavigate, useParams } from 'react-router-dom'
import { Field } from '@/components/shared/field'

/** Radix Select cannot hold '': this value stands for "no area". */
const NO_AREA = '__none__'

export default function EditWastePage() {
  const id = useParams().id
  const router = useNavigate()

  const { status, data, refetch } = useQuery(() => api.waste.get(Number(id)), [id])
  const record  = data ? unwrapRecord(data) : undefined
  const version = useRecordVersion(record)

  const wasteTypesQ = useQuery(() => api.lookups.wasteTypes(),     [])
  const statusQ     = useQuery(() => api.lookups.statuses('item'), [])
  const usersQ      = useQuery(() => api.lookups.users(),          [])
  const itemsQ      = useQuery(() => listAllItems(),               [])
  const areasQ      = useQuery(() => api.lookups.areas(),          [])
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

  const { mutate, pending, error } = useMutation(
    (body: Record<string, unknown>) => api.waste.update(Number(id), version.withVersion(body)),
    { onError: version.onError },
  )

  const [form, setForm] = useState({
    wasteTypeId:  '',
    description:  '',
    statusId:     '',
    assignedTo:   '',
    areaId:       '',
    linkedItemId: '',
    observedAt:   '',
  })

  useEffect(() => {
    if (!record || Object.keys(record).length === 0) return
    const obs = record
    setForm({
      wasteTypeId:  String(obs.wasteTypeId  ?? ''),
      description:  String(obs.description ?? ''),
      statusId:     String(obs.statusId     ?? ''),
      assignedTo:   String(obs.assignedTo   ?? ''),
      areaId:       obs.areaId == null ? '' : String(obs.areaId),
      linkedItemId: String(obs.linkedItemId ?? ''),
      observedAt:   utcToLocalDateTime(obs.observedAt as string | null),
    })
  }, [record])

  const set = (key: string, val: string) => setForm(f => ({ ...f, [key]: val }))

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    const body: Record<string, unknown> = {
      description: form.description,
    }
    if (!form.observedAt.trim()) {
      alert('Observed at is required.')
      return
    }
    if (form.wasteTypeId)  body.wasteTypeId  = Number(form.wasteTypeId)
    if (form.statusId)     body.statusId     = Number(form.statusId)
    if (form.assignedTo)   body.assignedTo   = Number(form.assignedTo)
    // Only send areaId when it changed, so an area archived since cannot block the save.
    const loadedArea = record?.areaId == null ? '' : String(record.areaId)
    if (form.areaId !== loadedArea) body.areaId = form.areaId ? Number(form.areaId) : null
    if (form.linkedItemId) body.linkedItemId = Number(form.linkedItemId)
    const observedAt = localDateTimeToUtcIso(form.observedAt)
    if (!observedAt) {
      alert('Observed at must be yyyy-MM-dd HH:mm:ss.')
      return
    }
    body.observedAt = observedAt

    const result = await mutate(body)
    if (result) {
      version.accept(result)
      router(`/waste/${id}`)
    }
  }

  if (status === 'loading' || status === 'idle') {
    return <div className="text-sm text-foreground">Loading…</div>
  }
  if (status === 'error') {
    return <div className="text-sm text-destructive">Could not load observation.</div>
  }
  if (lookupsLoading) {
    return <div className="text-sm text-foreground">Loading options…</div>
  }
  if (lookupError) {
    return <div className="text-sm text-destructive">Could not load form options: {lookupError}</div>
  }
  if (wasteTypes.length === 0 || statuses.length === 0 || users.length === 0) {
    return <div className="text-sm text-foreground">Waste types, item statuses and users must exist before this observation can be edited.</div>
  }

  return (
    <div className="max-w-xl space-y-4">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="sm" onClick={() => router(-1)}>
          <ArrowLeft className="h-4 w-4 mr-1" /> Back
        </Button>
        <h1 className="text-xl font-semibold">Edit Waste Observation</h1>
      </div>

      <StaleWriteBanner stale={version.stale} onReload={refetch} noun="observation" />

      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-sm">Observation details</CardTitle></CardHeader>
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

              <Field label="Observed At">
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
