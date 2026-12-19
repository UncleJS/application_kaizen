import { useState, FormEvent } from 'react'
import { useMutation, useQuery } from '@/hooks/use-api'
import { api, listAllPublicTenants, unwrapList, type ApiList } from '@/lib/api'
import { useRequireAuth } from '@/lib/auth-context'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { ArrowLeft } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { NONE_VALUE, areaPath, parentAreaOptions, selectToId, toAreaNode } from '@/lib/org-tree'

export default function NewAreaPage() {
  const router = useNavigate()
  const user = useRequireAuth()
  const { mutate, pending, error } = useMutation((body: unknown) => api.areas.create(body))

  const tenantsQ = useQuery(
    () => (user.isSuperAdmin ? listAllPublicTenants() : Promise.resolve(null)),
    [user.isSuperAdmin],
  )
  const tenants = unwrapList(tenantsQ.data).map((t: Record<string, unknown>) => ({ id: Number(t.id), name: String(t.name ?? '') }))
  const areasQ = useQuery(() => api.areas.list(), [])
  const areaNodes = unwrapList(areasQ.data).map(toAreaNode)
  const [form, setForm] = useState({ name: '', description: '', tenantId: user.tenantId, parentId: NONE_VALUE })
  const set = (k: string, v: string) => setForm(f => ({ ...f, [k]: v }))
  const parentOptions = parentAreaOptions(areaNodes, { tenantId: Number(form.tenantId) })

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    const result = await mutate({
      name:        form.name,
      description: form.description || undefined,
      tenantId:    form.tenantId,
      parentId:    selectToId(form.parentId) ?? undefined,
    }) as ApiList
    if (result) router('/admin/areas')
  }

  if (user.isSuperAdmin) {
    if (tenantsQ.status === 'loading' || tenantsQ.status === 'idle') {
      return <div className="text-sm text-foreground">Loading options…</div>
    }
    if (tenantsQ.status === 'error') {
      return <div className="text-sm text-destructive">Could not load tenants: {tenantsQ.error}</div>
    }
    if (tenants.length === 0) {
      return <div className="text-sm text-foreground">No tenants exist yet. Create a tenant first.</div>
    }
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
                <Label htmlFor="area-tenant" className="text-xs text-foreground">Tenant *</Label>
                <Select
                  value={String(form.tenantId)}
                  onValueChange={v => setForm(f => ({ ...f, tenantId: Number(v), parentId: NONE_VALUE }))}
                >
                  <SelectTrigger id="area-tenant">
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
                <p className="text-xs font-medium text-foreground">Tenant</p>
                <p className="text-sm text-muted-foreground py-1">{user.tenantName}</p>
              </div>
            )}
            <div className="space-y-1">
              <Label htmlFor="area-name" className="text-xs text-foreground">Name *</Label>
              <Input id="area-name" required value={form.name} onChange={e => set('name', e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="area-parent" className="text-xs text-foreground">Parent area</Label>
              <Select value={form.parentId} onValueChange={v => set('parentId', v)}>
                <SelectTrigger id="area-parent">
                  <SelectValue placeholder="None (top level)" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE_VALUE}>None (top level)</SelectItem>
                  {parentOptions.map(a => (
                    <SelectItem key={a.id} value={String(a.id)}>{areaPath(areaNodes, a.id)}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">Optional. Place this area under a larger one, e.g. a line under its plant.</p>
            </div>
            <div className="space-y-1">
              <Label htmlFor="area-description" className="text-xs text-foreground">Description</Label>
              <Textarea id="area-description" rows={3} value={form.description} onChange={e => set('description', e.target.value)} />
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
