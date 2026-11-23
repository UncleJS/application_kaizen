import { FormEvent } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useMutation, useQuery } from '@/hooks/use-api'
import { useFormFromQuery } from '@/hooks/use-form-from-query'
import { api, listAllItems, unwrapList, unwrapRecord } from '@/lib/api'
import { fmtDateForInput } from '@/lib/utils'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { DateOnlyInput } from '@/components/ui/date-only-input'
import { Textarea } from '@/components/ui/textarea'
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select'
import { Field } from '@/components/shared/field'
import { useRecordVersion } from '@/hooks/use-record-version'
import { StaleWriteBanner } from '@/components/shared/stale-write-banner'
import { lookupGate, MissingLookups } from '@/app/(app)/items/lookup-gate'

export default function EditBenefitPage() {
  const id = Number(useParams().id)
  const router = useNavigate()

  const { status, data, error: loadError, refetch } = useQuery(() => api.benefits.get(id), [id])
  const itemsQ = useQuery(() => listAllItems(), [])
  const usersQ = useQuery(() => api.lookups.users(), [])

  const benefit = unwrapRecord(data)
  const items = unwrapList(itemsQ.data)
  const users = unwrapList(usersQ.data)
  const itemTitle = items.find((item) => Number(item.id) === Number(benefit.itemId))?.title

  const [form, setForm] = useFormFromQuery(benefit, (row) => ({
    assignedTo: String(row.assignedTo ?? ''),
    description: String(row.description ?? ''),
    unit: String(row.unit ?? ''),
    baselineValue: row.baselineValue == null ? '' : String(row.baselineValue),
    targetValue: row.targetValue == null ? '' : String(row.targetValue),
    actualValue: row.actualValue == null ? '' : String(row.actualValue),
    measurementDate: fmtDateForInput(row.measurementDate as string | null),
  }))

  const gate = lookupGate({ items: itemsQ, users: usersQ })
  const version = useRecordVersion(benefit)
  const { mutate, pending, error } = useMutation(
    (body: Record<string, unknown>) => api.benefits.update(id, version.withVersion(body)),
    { onError: version.onError },
  )
  const set = (key: string, val: string) => setForm((current) => ({ ...current, [key]: val }))

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    const body: Record<string, unknown> = {}
    if (form.assignedTo) body.assignedTo = Number(form.assignedTo)
    body.description = form.description.trim()
    body.unit = form.unit.trim()
    body.baselineValue = form.baselineValue.trim()
    body.targetValue = form.targetValue.trim()
    body.actualValue = form.actualValue.trim()
    body.measurementDate = form.measurementDate || null
    const result = await mutate(body)
    if (!result) return
    version.accept(result)
    router(`/benefits/${id}`)
  }

  if (status === 'loading' || status === 'idle') {
    return <div className="text-sm text-foreground">Loading…</div>
  }
  if (status === 'error') {
    return <div className="text-sm text-destructive">{loadError}</div>
  }
  if (gate) return gate

  return (
    <div className="max-w-xl space-y-4">
      <h1 className="text-xl font-semibold">Edit Benefit</h1>
      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-sm">Benefit measurement</CardTitle></CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <StaleWriteBanner stale={version.stale} onReload={refetch} noun="benefit" />
            <MissingLookups lists={{ users }} />
            <Field label="Item">
              <p className="text-sm">{String(itemTitle ?? `Item #${String(benefit.itemId ?? '')}`)}</p>
            </Field>
            <Field label="Assigned to">
              <Select value={form.assignedTo || undefined} onValueChange={(v) => set('assignedTo', v)}>
                <SelectTrigger><SelectValue placeholder="Select user…" /></SelectTrigger>
                <SelectContent>
                  {users.map((user) => (
                    <SelectItem key={String(user.id ?? '')} value={String(user.id)}>
                      {String(user.firstName ?? '')} {String(user.lastName ?? '')}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <div className="grid grid-cols-2 gap-4">
              <Field label="Unit">
                <Input value={form.unit} onChange={(e) => set('unit', e.target.value)} />
              </Field>
              <Field label="Measurement date">
                <DateOnlyInput value={form.measurementDate} onChange={(v) => set('measurementDate', v)} />
              </Field>
              <Field label="Baseline">
                <Input value={form.baselineValue} onChange={(e) => set('baselineValue', e.target.value)} />
              </Field>
              <Field label="Target">
                <Input value={form.targetValue} onChange={(e) => set('targetValue', e.target.value)} />
              </Field>
              <Field label="Actual">
                <Input value={form.actualValue} onChange={(e) => set('actualValue', e.target.value)} />
              </Field>
            </div>
            <Field label="Description">
              <Textarea rows={3} value={form.description} onChange={(e) => set('description', e.target.value)} />
            </Field>
            {error && <p className="text-sm text-destructive">{error}</p>}
            <div className="flex gap-2 pt-1">
              <Button type="submit" disabled={pending}>{pending ? 'Saving…' : 'Save'}</Button>
              <Button type="button" variant="outline" onClick={() => router(-1)}>Cancel</Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}

