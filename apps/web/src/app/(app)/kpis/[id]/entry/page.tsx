import { useState, FormEvent } from 'react'
import { useMutation } from '@/hooks/use-api'
import { api } from '@/lib/api'
import { localToday } from '@/lib/utils'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button }  from '@/components/ui/button'
import { Input }   from '@/components/ui/input'
import { DateOnlyInput } from '@/components/ui/date-only-input'
import { Textarea } from '@/components/ui/textarea'
import { ArrowLeft } from 'lucide-react'
import { useNavigate, useParams } from 'react-router-dom'
import { Field as SharedField } from '@/components/shared/field'

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <SharedField label={label} className="space-y-1" labelClassName="text-xs text-foreground">{children}</SharedField>
}

export default function KpiEntryPage() {
  const id = useParams().id
  const router = useNavigate()

  const { mutate, pending, error } = useMutation((body: unknown) => api.kpis.addEntry(Number(id), body))

  const [form, setForm] = useState({ value: '', recordedAt: localToday(), note: '' })
  const set = (key: string, val: string) => setForm(f => ({ ...f, [key]: val }))

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    const body: Record<string, unknown> = {
      value:      form.value,
      recordedAt: form.recordedAt || localToday(),
    }
    if (form.note) body.note = form.note
    const result = await mutate(body)
    if (result) router('/kpis')
  }

  return (
    <div className="max-w-sm space-y-4">
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="icon" onClick={() => router(-1)}>
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <h1 className="text-xl font-semibold">Log KPI Entry</h1>
      </div>

      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-sm">Entry details</CardTitle></CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <Field label="Value *">
              <Input
                required
                type="number"
                step="any"
                value={form.value}
                onChange={e => set('value', e.target.value)}
              />
            </Field>
            <Field label="Recorded At">
              <DateOnlyInput
                value={form.recordedAt}
                onChange={v => set('recordedAt', v)}
              />
            </Field>
            <Field label="Note">
              <Textarea rows={2} value={form.note} onChange={e => set('note', e.target.value)} />
            </Field>
            {error && <p className="text-sm text-destructive">{error}</p>}
            <div className="flex gap-2 pt-2">
              <Button type="submit" disabled={pending || !form.value}>
                {pending ? 'Saving…' : 'Log Entry'}
              </Button>
              <Button type="button" variant="outline" onClick={() => router(-1)}>Cancel</Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
