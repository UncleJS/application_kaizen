import { useState, useEffect, FormEvent } from 'react'
import { useQuery, useMutation } from '@/hooks/use-api'
import { api, unwrapList, type ApiList } from '@/lib/api'
import { useRequireAuth } from '@/lib/auth-context'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { ArrowLeft } from 'lucide-react'
import { useNavigate, useParams } from 'react-router-dom'

export default function EditAreaPage() {
  const id = useParams().id
  const router = useNavigate()
  useRequireAuth()
  const { data } = useQuery(() => api.areas.list(), [])
  const { mutate, pending, error } = useMutation((body: unknown) => api.areas.update(Number(id), body))

  const [form, setForm] = useState({ name: '', description: '' })
  const [tenantName, setTenantName] = useState('')
  const set = (k: string, v: string) => setForm(f => ({ ...f, [k]: v }))

  useEffect(() => {
    const rows = unwrapList(data)
    const row = rows.find((r: Record<string, unknown>) => String(r.id) === id)
    if (row) {
      setForm({ name: String(row.name ?? ''), description: String(row.description ?? '') })
      setTenantName(String(row.tenantName ?? ''))
    }
  }, [data, id])

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    const result = await mutate({ name: form.name, description: form.description || undefined }) as ApiList
    if (result) router('/admin/areas')
  }

  return (
    <div className="max-w-xl space-y-4">
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="icon" onClick={() => router(-1)}>
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <h1 className="text-xl font-semibold">Edit Process Area</h1>
      </div>

      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-sm">Area details</CardTitle></CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1">
              <Label className="text-xs text-foreground">Tenant</Label>
              <p className="text-sm text-muted-foreground py-1">{tenantName}</p>
            </div>
            <div className="space-y-1">
              <Label className="text-xs text-foreground">Name *</Label>
              <Input required value={form.name} onChange={e => set('name', e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label className="text-xs text-foreground">Description</Label>
              <Textarea rows={3} value={form.description} onChange={e => set('description', e.target.value)} />
            </div>
            {error && <p className="text-sm text-destructive">{error}</p>}
            <div className="flex gap-2 pt-2">
              <Button type="submit" disabled={pending}>{pending ? 'Saving…' : 'Save Changes'}</Button>
              <Button type="button" variant="outline" onClick={() => router(-1)}>Cancel</Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
