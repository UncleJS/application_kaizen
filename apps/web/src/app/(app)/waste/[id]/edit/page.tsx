import { useState, useEffect, FormEvent } from 'react'
import { useQuery, useMutation } from '@/hooks/use-api'
import { api, listAllItems, unwrapList, type ApiList, unwrapRecord} from '@/lib/api'
import { fmtDateTimeForInput } from '@/lib/utils'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button }   from '@/components/ui/button'
import { DateTimeInput } from '@/components/ui/datetime-input'
import { Label }    from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select'
import { ArrowLeft } from 'lucide-react'
import { useNavigate, useParams } from 'react-router-dom'

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label>{label}</Label>
      {children}
    </div>
  )
}

export default function EditWastePage() {
  const id = useParams().id
  const router = useNavigate()

  const { status, data } = useQuery(() => api.waste.get(Number(id)), [id])

  const { data: wasteTypesData } = useQuery(() => api.lookups.wasteTypes(),     [])
  const { data: statusData }     = useQuery(() => api.lookups.statuses('item'), [])
  const { data: usersData }      = useQuery(() => api.lookups.users(),          [])
  const { data: itemsData }      = useQuery(() => listAllItems(),           [])

  const wasteTypes = unwrapList(wasteTypesData)
  const statuses   = unwrapList(statusData    )
  const users      = unwrapList(usersData     )
  const items      = unwrapList(itemsData     )

  const lookupsReady = wasteTypes.length > 0 && statuses.length > 0 && users.length > 0

  const { mutate, pending, error } = useMutation(
    (body: unknown) => api.waste.update(Number(id), body),
  )

  const [form, setForm] = useState({
    wasteTypeId:  '',
    description:  '',
    statusId:     '',
    assignedTo:   '',
    linkedItemId: '',
    observedAt:   '',
  })

  useEffect(() => {
    const obs = unwrapRecord(data)
    if (!obs) return
    setForm({
      wasteTypeId:  String(obs.wasteTypeId  ?? ''),
      description:  String(obs.description ?? ''),
      statusId:     String(obs.statusId     ?? ''),
      assignedTo:   String(obs.assignedTo   ?? ''),
      linkedItemId: String(obs.linkedItemId ?? ''),
      observedAt:   fmtDateTimeForInput(obs.observedAt as string | null),
    })
  }, [data])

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
    if (form.linkedItemId) body.linkedItemId = Number(form.linkedItemId)
    body.observedAt = form.observedAt

    const result = await mutate(body) as ApiList
    if (result) {
      router(`/waste/${id}`)
    }
  }

  if (status === 'loading' || status === 'idle') {
    return <div className="text-sm text-foreground">Loading…</div>
  }
  if (status === 'error') {
    return <div className="text-sm text-destructive">Could not load observation.</div>
  }
  if (!lookupsReady) {
    return <div className="text-sm text-foreground">Loading options…</div>
  }

  return (
    <div className="max-w-xl space-y-4">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="sm" onClick={() => router(-1)}>
          <ArrowLeft className="h-4 w-4 mr-1" /> Back
        </Button>
        <h1 className="text-xl font-semibold">Edit Waste Observation</h1>
      </div>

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
