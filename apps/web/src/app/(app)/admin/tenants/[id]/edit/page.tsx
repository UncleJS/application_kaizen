import { useState, useMemo, useEffect, FormEvent } from 'react'
import { useQuery } from '@/hooks/use-api'
import { api, unwrapRecord} from '@/lib/api'
import { PageHeader } from '@/components/shared/page-header'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent } from '@/components/ui/card'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useNavigate, useParams } from 'react-router-dom'

export default function EditTenantPage() {
  const router = useNavigate()
  const params = useParams()
  const tenantId = Number(params?.id)

  const { status, data: tenantData, error: loadError } = useQuery(() => api.tenants.get(tenantId), [tenantId])
  const tenant = useMemo(() => (tenantData ? unwrapRecord(tenantData) : {}), [tenantData])

  const [name,     setName]     = useState('')
  const [isActive, setIsActive] = useState(true)
  const [error,    setError]    = useState<string | null>(null)
  const [pending,  setPending]  = useState(false)

  useEffect(() => {
    if (status === 'success' && Object.keys(tenant).length > 0) {
      setName(String(tenant.name ?? ''))
      setIsActive((tenant.isActive as boolean) ?? true)
    }
  }, [tenant, status])

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setPending(true)
    try {
      await api.tenants.update(tenantId, { name, isActive })
      router('/admin/tenants')
    } catch (err: unknown) {
      setError((err as Error).message ?? 'Failed to update tenant')
    } finally {
      setPending(false)
    }
  }

  if (status === 'loading' || status === 'idle') {
    return <p className="text-sm text-foreground py-8">Loading…</p>
  }
  if (status === 'error') {
    return <p className="text-sm text-destructive py-8">Could not load tenant: {loadError}</p>
  }

  return (
    <div className="space-y-6 max-w-lg">
      <PageHeader
        title="Edit Tenant"
        description={`slug: ${tenant.slug}`}
        breadcrumb={[
          { label: 'Tenants', href: '/admin/tenants' },
          { label: 'Edit' },
        ]}
      />

      <Card className="border-border/60">
        <CardContent className="pt-6">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="name">Tenant Name</Label>
              <Input
                id="name"
                required
                value={name}
                onChange={e => setName(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="active">Status</Label>
              <Select value={String(isActive)} onValueChange={v => setIsActive(v === 'true')}>
                <SelectTrigger id="active">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="true">Active</SelectItem>
                  <SelectItem value="false">Inactive</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {error && (
              <p className="text-sm text-destructive bg-destructive/10 rounded px-3 py-2">{error}</p>
            )}

            <div className="flex gap-2 pt-2">
              <Button type="submit" disabled={pending}>
                {pending ? 'Saving…' : 'Save Changes'}
              </Button>
              <Button type="button" variant="ghost" onClick={() => router(-1)}>
                Cancel
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
