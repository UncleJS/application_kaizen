'use client'

import { useState, FormEvent } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { useMutation } from '@/hooks/use-api'
import { api, type ApiList  } from '@/lib/api'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button }  from '@/components/ui/button'
import { Input }   from '@/components/ui/input'
import { DateOnlyInput } from '@/components/ui/date-only-input'
import { Label }   from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { ArrowLeft } from 'lucide-react'

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1">
      <Label className="text-xs text-foreground">{label}</Label>
      {children}
    </div>
  )
}

export default function KpiEntryPage() {
  const id = useParams<{ id: string }>()?.id
  const router = useRouter()

  const { mutate, pending, error } = useMutation((body: unknown) => api.kpis.addEntry(Number(id), body))

  const [form, setForm] = useState({ value: '', recordedAt: '', note: '' })
  const set = (key: string, val: string) => setForm(f => ({ ...f, [key]: val }))

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    const body: Record<string, unknown> = {
      value:      form.value,
      recordedAt: form.recordedAt ? new Date(form.recordedAt).toISOString() : new Date().toISOString() }
    if (form.note) body.note = form.note
    const result = await mutate(body) as ApiList
    if (result) router.push('/kpis')
  }

  return (
    <div className="max-w-sm space-y-4">
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="icon" onClick={() => router.back()}>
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
              <Button type="button" variant="outline" onClick={() => router.back()}>Cancel</Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
