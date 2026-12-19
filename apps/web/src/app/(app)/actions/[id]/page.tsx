import { useQuery } from '@/hooks/use-api'
import { api, unwrapList, unwrapRecord} from '@/lib/api'
import { fmtDateTime, fmtDate, isOverdue, hasRole } from '@/lib/utils'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { ArrowLeft, CheckSquare } from 'lucide-react'
import { ArchiveButton } from '@/components/shared/archive-button'
import { useAuth } from '@/lib/auth-context'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ACTION_DONE_STATUSES } from '@kaizen/shared'

function buildMap(arr: Record<string, unknown>[]): Record<number, string> {
  const m: Record<number, string> = {}
  for (const x of arr ?? []) m[x.id as number] = String(x.label ?? x.name ?? x.email ?? String(x.id))
  return m
}
function buildUserMap(arr: Record<string, unknown>[]): Record<number, string> {
  const m: Record<number, string> = {}
  for (const x of arr ?? []) {
    m[x.id as number] = `${x.firstName ?? ''} ${x.lastName ?? ''}`.trim() || String(x.email ?? x.id)
  }
  return m
}

export default function ActionDetailPage() {
  const id = useParams().id
  const router  = useNavigate()

  const auth    = useAuth()
  const authUser = auth.status === 'authenticated' ? auth.user : null
  const canWrite  = authUser ? hasRole(authUser.roleCode, 'contributor') : false
  const canArchive = authUser ? hasRole(authUser.roleCode, 'manager') : false

  const { status, data, error } = useQuery(() => api.actions.get(Number(id)), [id])
  const { data: statusData }    = useQuery(() => api.lookups.statuses('action'), [])
  const { data: priorityData }  = useQuery(() => api.lookups.priorities(), [])
  const { data: usersData }     = useQuery(() => api.lookups.users(), [])

  const action = unwrapRecord(data) ?? {}
  const { data: linkedItemData } = useQuery(
    () => action.itemId ? api.items.get(action.itemId as number) : Promise.resolve(null),
    [action.itemId]
  )

  if (status === 'loading' || status === 'idle') {
    return <div className="text-sm text-foreground">Loading…</div>
  }
  if (status === 'error') {
    return <div className="text-sm text-destructive">Error: {error}</div>
  }

  const statMap  = buildMap    (unwrapList(statusData  ))
  const priMap   = buildMap    (unwrapList(priorityData))
  const userMap  = buildUserMap(unwrapList(usersData   ))
  const linkedItem = unwrapRecord(linkedItemData) ?? null

  const statusLabel = statMap[action.statusId as number] ?? '—'
  const statusCode  = String(
    (unwrapList(statusData) as Record<string, unknown>[]).find((s) => s.id === action.statusId)?.code ?? '',
  )
  // Overdue only while the action is still open: complete and cancelled
  // actions are never overdue, whatever their due date.
  const overdue     = isOverdue(action.dueDate as string)
    && !action.completedAt
    && !ACTION_DONE_STATUSES.includes(statusCode)

  return (
    <div className="space-y-5 max-w-2xl">
      {/* Header */}
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="sm" onClick={() => router(-1)}>
          <ArrowLeft className="h-4 w-4 mr-1" /> Back
        </Button>
        <CheckSquare className="h-5 w-5 text-primary shrink-0" />
        <h1 className="text-xl font-semibold flex-1 truncate">{String(action.title ?? "")}</h1>
        <Badge variant={overdue ? 'destructive' : 'outline'}>{statusLabel}</Badge>
      </div>

      {/* Fields */}
      <Card>
        <CardContent className="pt-5 grid grid-cols-2 gap-x-8 gap-y-3 text-sm">
          <Row label="Priority"   value={priMap[action.priorityId as number]} />
          <Row label="Assigned"   value={userMap[action.assignedTo as number]} />
          <Row label="Due"        value={fmtDate(String(action.dueDate ?? ""))} highlight={overdue} />
          <Row label="Completed"  value={fmtDate(String(action.completedAt ?? ""))} />
          <Row label="Created"    value={fmtDateTime(String(action.createdAt ?? ""))} />
          <Row label="Updated"    value={fmtDateTime(String(action.updatedAt ?? ""))} />
          {!!action.itemId && (
            <div>
              <p className="text-xs text-foreground">Linked Item</p>
              <Link to={`/items/${action.itemId}`} className="font-medium text-primary hover:underline">
                {linkedItem?.refNumber ? String(linkedItem.refNumber) : `Item #${String(action.itemId ?? "")}`}{linkedItem?.title ? ` — ${String(linkedItem.title)}` : ''}
              </Link>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Description */}
      {!!action.description && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Description</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-foreground whitespace-pre-wrap">{String(action.description ?? "")}</p>
          </CardContent>
        </Card>
      )}

      {/* Actions */}
      <div className="flex gap-2">
        {canWrite && (
          <Link to={`/actions/${id}/edit`}>
            <Button variant="outline" size="sm">Edit</Button>
          </Link>
        )}
        {canArchive && (
          <ArchiveButton noun="action" archive={() => api.actions.archive(Number(id))} onDone={() => router('/actions')} />
        )}
      </div>
    </div>
  )
}

function Row({ label, value, highlight }: { label: string; value?: string | null; highlight?: boolean }) {
  return (
    <div>
      <p className="text-xs text-foreground">{label}</p>
      <p className={`font-medium ${highlight ? 'text-destructive' : ''}`}>{value ?? '—'}</p>
    </div>
  )
}
