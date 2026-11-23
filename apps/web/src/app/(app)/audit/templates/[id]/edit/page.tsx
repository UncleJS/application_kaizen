import { useState, useEffect, FormEvent } from 'react'
import { useQuery, useMutation } from '@/hooks/use-api'
import { api, unwrapList, unwrapRecord } from '@/lib/api'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button }   from '@/components/ui/button'
import { Input }    from '@/components/ui/input'
import { Label }    from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { ArrowLeft, Plus, Trash2 } from 'lucide-react'
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select'
import { useNavigate, useParams } from 'react-router-dom'
import { Field as SharedField } from '@/components/shared/field'

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <SharedField label={label} className="space-y-1" labelClassName="text-xs text-foreground">{children}</SharedField>
}

export default function EditAuditTemplatePage() {
  const id = useParams().id
  const router = useNavigate()

  const { status, data } = useQuery(() => api.audit.templates.get(Number(id)), [id])

  const pillarQ = useQuery(() => api.lookups.sPillars(), [])
  const areaQ   = useQuery(() => api.lookups.areas(), [])
  const pillarData = pillarQ.data
  const areaData   = areaQ.data
  const pillars = unwrapList(pillarData)
  const areas = unwrapList(areaData)

  const { mutate, pending, error } = useMutation((body: unknown) =>
    api.audit.templates.update(Number(id), body),
  )

  type ChecklistItem = {
    id?: string
    sPillarId: string
    question: string
    guidance: string
    maxScore: string
  }

  const [form, setForm] = useState({ name: '', description: '', areaId: '__none__' })
  const [items, setItems] = useState<ChecklistItem[]>([])

  useEffect(() => {
    const row = unwrapRecord(data)
    if (!row || Object.keys(row).length === 0) return

    const rawItems = (row.items as Record<string, unknown>[] | undefined) ?? []

    setForm({
      name:  String(row.name ?? ''),
      description:  String(row.description ?? ''),
      areaId:      row.areaId ? String(row.areaId) : '__none__',
    })

    setItems(rawItems.map((it) => ({
      id: String(it.id ?? ''),
      sPillarId: String(it.sPillarId ?? ''),
      question: String(it.question ?? ''),
      guidance: String(it.guidance ?? ''),
      maxScore: String(it.maxScore ?? 5),
    })))
  }, [data])

  const set = (key: string, val: string) => setForm(f => ({ ...f, [key]: val }))

  function addItem() {
    setItems((prev) => [...prev, { sPillarId: '', question: '', guidance: '', maxScore: '5' }])
  }

  function removeItem(i: number) {
    setItems((prev) => prev.filter((_, idx) => idx !== i))
  }

  function setItem(i: number, key: keyof ChecklistItem, val: string) {
    setItems((prev) => prev.map((it, idx) => (idx === i ? { ...it, [key]: val } : it)))
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()

    for (const it of items) {
      if (!it.sPillarId || !it.question.trim()) {
        alert('Each checklist item must have both 5S pillar and question. Remove incomplete rows if not needed.')
        return
      }
    }

    const cleanedItems = items
      .map((it) => ({
        ...(it.id ? { id: Number(it.id) } : {}),
        sPillarId: Number(it.sPillarId),
        question: it.question,
        guidance: it.guidance,
        ...(it.maxScore ? { maxScore: Number(it.maxScore) } : {}),
      }))

    const body: Record<string, unknown> = {
      name: form.name.trim(),
      description: form.description.trim() ? form.description : null,
      areaId: form.areaId !== '__none__' ? Number(form.areaId) : null,
      items: cleanedItems,
    }
    const result = await mutate(body)
    if (result) router('/audit')
  }

  if (status === 'loading' || status === 'idle') {
    return <div className="text-sm text-foreground">Loading…</div>
  }
  if (status === 'error') {
    return <div className="text-sm text-destructive">Could not load template.</div>
  }

  if (pillarQ.status === 'loading' || pillarQ.status === 'idle' || areaQ.status === 'loading' || areaQ.status === 'idle') {
    return <div className="text-sm text-foreground">Loading options…</div>
  }
  if (pillarQ.status === 'error' || areaQ.status === 'error') {
    return <div className="text-sm text-destructive">Could not load form options: {pillarQ.error ?? areaQ.error}</div>
  }
  if (pillars.length === 0) {
    return <div className="text-sm text-foreground">No 5S pillars are set up. Ask an administrator to add them before creating checklist items.</div>
  }

  return (
    <div className="max-w-xl space-y-4">
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="icon" onClick={() => router(-1)}>
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <h1 className="text-xl font-semibold">Edit Audit Template</h1>
      </div>

      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-sm">Template details</CardTitle></CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <Field label="Name *">
              <Input required value={form.name} onChange={e => set('name', e.target.value)} />
            </Field>
            <Field label="Description">
              <Textarea rows={2} value={form.description} onChange={e => set('description', e.target.value)} />
            </Field>
            <Field label="Area">
                <Select value={form.areaId} onValueChange={v => set('areaId', v)}>
                  <SelectTrigger><SelectValue placeholder="Select…" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none__">No area</SelectItem>
                    {areas.map((a: Record<string, unknown>) => <SelectItem key={String(a.id ?? "")} value={String(a.id)}>{String(a.name ?? "")}</SelectItem>)}
                  </SelectContent>
                </Select>
            </Field>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label className="text-xs text-foreground">Checklist Items</Label>
                <Button type="button" variant="outline" size="sm" onClick={addItem}>
                  <Plus className="h-3 w-3 mr-1" /> Add Item
                </Button>
              </div>
              {items.map((it, i) => (
                <div key={`${it.id ?? 'new'}-${i}`} className="border rounded p-3 space-y-2">
                  <div className="grid grid-cols-2 gap-2">
                    <Field label="5S Pillar *">
                      <Select value={it.sPillarId} onValueChange={v => setItem(i, 'sPillarId', v)}>
                        <SelectTrigger><SelectValue placeholder="Select…" /></SelectTrigger>
                        <SelectContent>
                          {pillars.map((p: Record<string, unknown>) => (
                            <SelectItem key={String(p.id ?? "")} value={String(p.id)}>{String(p.label ?? "")}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </Field>
                    <Field label="Max Score">
                      <Input type="number" min="1" max="10" value={it.maxScore} onChange={e => setItem(i, 'maxScore', e.target.value)} />
                    </Field>
                  </div>
                  <Field label="Question *">
                    <Input value={it.question} onChange={e => setItem(i, 'question', e.target.value)} />
                  </Field>
                  <Field label="Guidance">
                    <Input value={it.guidance} onChange={e => setItem(i, 'guidance', e.target.value)} />
                  </Field>
                  <Button type="button" variant="ghost" size="sm" onClick={() => removeItem(i)}>
                    <Trash2 className="h-3 w-3 mr-1" /> Remove
                  </Button>
                </div>
              ))}
              <p className="text-xs text-foreground">Changes to checklist items apply to future runs.</p>
            </div>

            {error && <p className="text-sm text-destructive">{error}</p>}
            <div className="flex gap-2 pt-2">
              <Button type="submit" disabled={pending}>
                {pending ? 'Saving…' : 'Save Changes'}
              </Button>
              <Button type="button" variant="outline" onClick={() => router(-1)}>Cancel</Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
