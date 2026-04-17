import { useState, useEffect, FormEvent } from 'react'
import { useMutation } from '@/hooks/use-api'
import { api, type ApiList } from '@/lib/api'
import { useRequireAuth } from '@/lib/auth-context'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { ArrowLeft } from 'lucide-react'
import { useNavigate } from 'react-router-dom'

export default function NewAreaPage() {
  const router = useNavigate()
  const user = useRequireAuth()
  const { mutate, pending, error } = useMutation((body: unknown) => api.areas.create(body))

  const [tenants, setTenants] = useState<{ id: number; name: string }[]>([])
  const [form, setForm] = useState({ name: '', description: '', tenantId: user.tenantId })
  const set = (k: string, v: string) => setForm(f => ({ ...f, [k]: v }))

  useEffect(() => {
    if (user.isSuperAdmin) {
      api.tenants.listPublic()
        .then(r => setTenants(r.data))
        .catch(() => {})
    }
  }, [user.isSuperAdmin])

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    const result = await mutate({
      name:        form.name,
      description: form.description || undefined,
      tenantId:    form.tenantId,
    }) as ApiList
    if (result) router('/admin/areas')
  }

  return (
    <div className="max-w-xl space-y-4">
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="icon" onClick={() => router(-1)}>
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <h1 className="text-xl font-semibold">New Process Area</h1>
      </div>

      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-sm">Area details</CardTitle></CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            {user.isSuperAdmin ? (
              <div className="space-y-1">
                <Label className="text-xs text-foreground">Tenant *</Label>
                <Select
                  value={String(form.tenantId)}
                  onValueChange={v => setForm(f => ({ ...f, tenantId: Number(v) }))}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select tenant…" />
                  </SelectTrigger>
                  <SelectContent>
                    {tenants.map(t => (
                      <SelectItem key={t.id} value={String(t.id)}>{t.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ) : (
              <div className="space-y-1">
                <Label className="text-xs text-foreground">Tenant</Label>
                <p className="text-sm text-muted-foreground py-1">{user.tenantName}</p>
              </div>
            )}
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
              <Button type="submit" disabled={pending}>{pending ? 'Saving…' : 'Create Area'}</Button>
              <Button type="button" variant="outline" onClick={() => router(-1)}>Cancel</Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
