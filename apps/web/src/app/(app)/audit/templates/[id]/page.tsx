'use client'

import { useParams, useRouter } from 'next/navigation'
import { useQuery, useMutation } from '@/hooks/use-api'
import { api } from '@/lib/api'
import { hasRole } from '@/lib/utils'
import { useAuth } from '@/lib/auth-context'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { ArrowLeft, Pencil } from 'lucide-react'
import Link from 'next/link'

export default function ViewAuditTemplatePage() {
  const { id } = useParams<{ id: string }>()
  const router = useRouter()

  const { status: authStatus, user: authUser } = useAuth() as any
  const canWrite  = authUser ? hasRole(authUser.roleCode, 'contributor') : false
  const canDelete = authUser ? hasRole(authUser.roleCode, 'manager') : false

  const { data, status } = useQuery(() => api.audit.templates.get(Number(id)), [id])
  const { mutate: archive } = useMutation(() => api.audit.templates.archive(Number(id)))

  const row = (data as any)?.data

  if (status === 'loading' || status === 'idle') return <div className="text-muted-foreground text-sm">Loading…</div>
  if (!row) return <div className="text-muted-foreground text-sm">Template not found.</div>

  const items: any[] = row.items ?? []

  return (
    <div className="max-w-2xl space-y-4">
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="icon" onClick={() => router.back()}>
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <h1 className="text-xl font-semibold flex-1">{row.name}</h1>
        {canWrite && (
          <Link href={`/audit/templates/${id}/edit`}>
            <Button variant="outline" size="sm">
              <Pencil className="h-3 w-3 mr-1" /> Edit
            </Button>
          </Link>
        )}
      </div>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm">Template Details</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          {row.description && (
            <div>
              <p className="text-xs text-muted-foreground mb-1">Description</p>
              <p>{row.description}</p>
            </div>
          )}
          <div>
            <p className="text-xs text-muted-foreground">Created</p>
            <p>{new Date(row.createdAt).toLocaleDateString()}</p>
          </div>
        </CardContent>
      </Card>

      {items.length > 0 && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Checklist Items ({items.length})</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="space-y-2 text-sm">
              {items.map((it: any, i: number) => (
                <li key={it.id ?? i} className="border rounded p-2 space-y-1">
                  <p className="font-medium">{it.question}</p>
                  {it.guidance && <p className="text-muted-foreground text-xs">{it.guidance}</p>}
                  <p className="text-xs text-muted-foreground">Max score: {it.maxScore ?? 5}</p>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      <div className="flex gap-2">
        {canDelete && (
          <Button
            variant="destructive"
            size="sm"
            onClick={async () => {
              await archive(null)
              router.push('/audit')
            }}
          >
            Archive
          </Button>
        )}
      </div>
    </div>
  )
}
