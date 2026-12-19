import { useQuery, useMutation } from '@/hooks/use-api'
import { api, unwrapRecord } from '@/lib/api'
import { fmtDateTime, hasRole } from '@/lib/utils'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { ArrowLeft, Pencil } from 'lucide-react'
import { useAuth } from '@/lib/auth-context'
import { Link, useNavigate, useParams } from 'react-router-dom'

export default function ViewAuditTemplatePage() {
  const id = useParams().id
  const router = useNavigate()

  const auth    = useAuth()
  const authUser = auth.status === 'authenticated' ? auth.user : null
  const canWrite  = authUser ? hasRole(authUser.roleCode, 'contributor') : false

  const { data, status } = useQuery(() => api.audit.templates.get(Number(id)), [id])
  // The API lets a manager or above archive this record.
  const canDelete = authUser ? hasRole(authUser.roleCode, 'manager') : false
  const { mutate: archive } = useMutation(() => api.audit.templates.archive(Number(id)))

  const row = unwrapRecord(data)

  if (status === 'loading' || status === 'idle') return <div className="text-foreground text-sm">Loading…</div>
  if (!row) return <div className="text-foreground text-sm">Template not found.</div>

  const items: Record<string, unknown>[] = (row?.items as Record<string, unknown>[]) ?? []

  return (
    <div className="max-w-2xl space-y-4">
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="icon" onClick={() => router(-1)}>
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <h1 className="text-xl font-semibold flex-1">{String(row.name ?? "")}</h1>
        {canWrite && (
          <Link to={`/audit/templates/${id}/edit`}>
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
          {!!row.description && (
            <div>
              <p className="text-xs text-foreground mb-1">Description</p>
              <p>{String(row.description ?? "")}</p>
            </div>
          )}
          <div>
            <p className="text-xs text-foreground">Created</p>
            <p>{fmtDateTime(row.createdAt as string)}</p>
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
              {items.map((it: Record<string, unknown>, i: number) => (
                 <li key={String(it.id ?? i)} className="border rounded p-2 space-y-1">
                   <p className="font-medium">{String(it.question ?? "")}</p>
                   {!!it.guidance && <p className="text-foreground text-xs">{String(it.guidance ?? "")}</p>}
                   <p className="text-xs text-foreground">Max score: {String(it.maxScore ?? 5)}</p>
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
              if (!confirm('Archive this audit template?')) return
              const result = await archive(null)
              if (result) router('/audit')
            }}
          >
            Archive
          </Button>
        )}
      </div>
    </div>
  )
}
