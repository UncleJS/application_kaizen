'use client'

import { useState, FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { api } from '@/lib/api'
import { PageHeader } from '@/components/shared/page-header'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent } from '@/components/ui/card'

export default function NewTenantPage() {
  const router = useRouter()

  const [name,  setName]  = useState('')
  const [slug,  setSlug]  = useState('')
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setPending(true)
    try {
      await api.tenants.create({ name, slug })
      router.push('/admin/tenants')
    } catch (err: unknown) {
      setError((err as Error).message ?? 'Failed to create tenant')
    } finally {
      setPending(false)
    }
  }

  return (
    <div className="space-y-6 max-w-lg">
      <PageHeader
        title="New Tenant"
        description="Provision a new workspace"
        breadcrumb={[
          { label: 'Tenants', href: '/admin/tenants' },
          { label: 'New' },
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
                placeholder="Acme Corp"
                value={name}
                onChange={e => {
                  setName(e.target.value)
                  if (!slug) {
                    setSlug(e.target.value.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, ''))
                  }
                }}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="slug">Workspace Slug</Label>
              <Input
                id="slug"
                required
                placeholder="acme-corp"
                pattern="[a-z0-9][a-z0-9-]*"
                value={slug}
                onChange={e => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))}
              />
              <p className="text-xs text-foreground">Lowercase letters, numbers, and hyphens only.</p>
            </div>

            {error && (
              <p className="text-sm text-destructive bg-destructive/10 rounded px-3 py-2">{error}</p>
            )}

            <div className="flex gap-2 pt-2">
              <Button type="submit" disabled={pending}>
                {pending ? 'Creating…' : 'Create Tenant'}
              </Button>
              <Button type="button" variant="ghost" onClick={() => router.back()}>
                Cancel
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
