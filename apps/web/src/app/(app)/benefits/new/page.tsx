import { FormEvent, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useMutation, useQuery } from '@/hooks/use-api'
import { api, listAllItems, unwrapList, unwrapRecord } from '@/lib/api'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { DateOnlyInput } from '@/components/ui/date-only-input'
import { Textarea } from '@/components/ui/textarea'
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select'
import { Field } from '@/components/shared/field'
import { lookupGate, MissingLookups } from '@/app/(app)/items/lookup-gate'
import { benefitValueError } from '../benefit-values'

export default function NewBenefitPage() {
  const router = useNavigate()
  const [searchParams] = useSearchParams()
  const presetItemId = searchParams.get('itemId') ?? ''

  const itemsQ = useQuery(() => listAllItems(), [])
  const typesQ = useQuery(() => api.lookups.benefitTypes(), [])
  const usersQ = useQuery(() => api.lookups.users(), [])

  const items = unwrapList(itemsQ.data)
  const types = unwrapList(typesQ.data)
  const users = unwrapList(usersQ.data)

  const gate = lookupGate({ items: itemsQ, 'benefit types': typesQ, users: usersQ })

  const { mutate, pending, error, setError } = useMutation((body: unknown) => api.benefits.create(body))

  const [form, setForm] = useState({
    itemId: presetItemId,
    benefitTypeId: '',
    assignedTo: '',
    description: '',
    unit: '',
    baselineValue: '',
    targetValue: '',
    actualValue: '',
    baselineDate: '',
    measurementDate: '',
  })

  const set = (key: string, val: string) => setForm((f) => ({ ...f, [key]: val }))

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    const valueError = benefitValueError(form)
    if (valueError) { setError(valueError); return }
    const body: Record<string, unknown> = {
      itemId: Number(form.itemId),
      benefitTypeId: Number(form.benefitTypeId),
      assignedTo: Number(form.assignedTo),
    }
    if (form.description.trim()) body.description = form.description.trim()
    if (form.unit.trim()) body.unit = form.unit.trim()
    if (form.baselineValue.trim()) body.baselineValue = form.baselineValue.trim()
    if (form.targetValue.trim()) body.targetValue = form.targetValue.trim()
    if (form.actualValue.trim()) body.actualValue = form.actualValue.trim()
    if (form.baselineDate) body.baselineDate = form.baselineDate
    if (form.measurementDate) body.measurementDate = form.measurementDate

    const result = await mutate(body)
    const created = unwrapRecord(result)
    if (created?.id) router(`/benefits/${created.id}`)
  }

  const ready = Boolean(form.itemId && form.benefitTypeId && form.assignedTo)

  if (gate) return gate

  return (
    <div className="max-w-xl space-y-4">
      <h1 className="text-xl font-semibold">New Benefit</h1>
      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-sm">Benefit measurement</CardTitle></CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <MissingLookups lists={{ items, 'benefit types': types, users }} />
            <Field label="Item *">
              <Select value={form.itemId || undefined} onValueChange={(v) => set('itemId', v)}>
                <SelectTrigger><SelectValue placeholder="Select item…" /></SelectTrigger>
                <SelectContent>
                  {items.map((item) => (
                    <SelectItem key={String(item.id ?? '')} value={String(item.id)}>
                      {String(item.title ?? `Item #${String(item.id ?? '')}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <div className="grid grid-cols-2 gap-4">
              <Field label="Benefit type *">
                <Select value={form.benefitTypeId || undefined} onValueChange={(v) => set('benefitTypeId', v)}>
                  <SelectTrigger><SelectValue placeholder="Select…" /></SelectTrigger>
                  <SelectContent>
                    {types.map((t) => (
                      <SelectItem key={String(t.id ?? '')} value={String(t.id)}>{String(t.label ?? '')}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field label="Assigned to *">
                <Select value={form.assignedTo || undefined} onValueChange={(v) => set('assignedTo', v)}>
                  <SelectTrigger><SelectValue placeholder="Select user…" /></SelectTrigger>
                  <SelectContent>
                    {users.map((u) => (
                      <SelectItem key={String(u.id ?? '')} value={String(u.id)}>
                        {String(u.firstName ?? '')} {String(u.lastName ?? '')}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field label="Unit">
                <Input value={form.unit} onChange={(e) => set('unit', e.target.value)} placeholder="hours/week" />
              </Field>
              <div />
              <Field label="Baseline">
                <Input inputMode="decimal" value={form.baselineValue} onChange={(e) => set('baselineValue', e.target.value)} />
              </Field>
              <Field label="Baseline measured on">
                <DateOnlyInput value={form.baselineDate} onChange={(v) => set('baselineDate', v)} />
              </Field>
              <Field label="Target">
                <Input inputMode="decimal" value={form.targetValue} onChange={(e) => set('targetValue', e.target.value)} />
              </Field>
              <div />
              <Field label="Actual">
                <Input inputMode="decimal" value={form.actualValue} onChange={(e) => set('actualValue', e.target.value)} />
              </Field>
              <Field label="Actual measured on">
                <DateOnlyInput value={form.measurementDate} onChange={(v) => set('measurementDate', v)} />
              </Field>
            </div>
            <p className="text-xs text-foreground">Baseline, target and actual are numbers in the unit above.</p>
            <Field label="Description">
              <Textarea rows={3} value={form.description} onChange={(e) => set('description', e.target.value)} />
            </Field>

            {error && <p className="text-sm text-destructive">{error}</p>}

            <div className="flex gap-2 pt-1">
              <Button type="submit" disabled={pending || !ready}>
                {pending ? 'Saving…' : 'Create benefit'}
              </Button>
              <Button type="button" variant="outline" onClick={() => router(-1)}>Cancel</Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}

