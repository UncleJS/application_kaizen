'use client'

import { useParams, useRouter } from 'next/navigation'
import Link from 'next/link'
import { useQuery } from '@/hooks/use-api'
import { api } from '@/lib/api'
import { fmtDateTime, fmtDate, isOverdue, hasRole } from '@/lib/utils'
import { useAuth } from '@/lib/auth-context'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { ArrowLeft, CheckSquare } from 'lucide-react'

function buildMap(arr: any[]): Record<number, string> {
  const m: Record<number, string> = {}
  for (const x of arr ?? []) m[x.id] = x.label ?? x.name ?? x.email ?? String(x.id)
  return m
}
function buildUserMap(arr: any[]): Record<number, string> {
  const m: Record<number, string> = {}
  for (const x of arr ?? []) {
    m[x.id] = `${x.firstName ?? ''} ${x.lastName ?? ''}`.trim() || x.email || String(x.id)
  }
  return m
}

export default function ActionDetailPage() {
  const { id } = useParams<{ id: string }>()
  const router  = useRouter()

  const { status: authStatus, user: authUser } = useAuth() as any
  const canWrite  = authUser ? hasRole(authUser.roleCode, 'contributor') : false
  const canDelete = authUser ? hasRole(authUser.roleCode, 'manager') : false

  const { status, data, error } = useQuery(() => api.actions.get(Number(id)), [id])
  const { data: statusData }    = useQuery(() => api.lookups.statuses('action'), [])
  const { data: priorityData }  = useQuery(() => api.lookups.priorities(), [])
  const { data: usersData }     = useQuery(() => api.lookups.users(), [])

  const action = (data as any)?.data ?? {}
  const { data: linkedItemData } = useQuery(
    () => action.itemId ? api.items.get(action.itemId) : Promise.resolve(null),
    [action.itemId]
  )

  if (status === 'loading' || status === 'idle') {
    return <div className="text-sm text-foreground">Loading…</div>
  }
  if (status === 'error') {
    return <div className="text-sm text-destructive">Error: {error}</div>
  }

  const statMap  = buildMap    ((statusData   as any)?.data)
  const priMap   = buildMap    ((priorityData as any)?.data)
  const userMap  = buildUserMap((usersData    as any)?.data)
  const linkedItem = (linkedItemData as any)?.data ?? null

  const statusLabel = statMap[action.statusId] ?? '—'
  const overdue     = isOverdue(action.dueDate) && !action.completedAt

  return (
    <div className="space-y-5 max-w-2xl">
      {/* Header */}
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="sm" onClick={() => router.back()}>
          <ArrowLeft className="h-4 w-4 mr-1" /> Back
        </Button>
        <CheckSquare className="h-5 w-5 text-primary shrink-0" />
        <h1 className="text-xl font-semibold flex-1 truncate">{action.title}</h1>
        <Badge variant={overdue ? 'destructive' : 'outline'}>{statusLabel}</Badge>
      </div>

      {/* Fields */}
      <Card>
        <CardContent className="pt-5 grid grid-cols-2 gap-x-8 gap-y-3 text-sm">
          <Row label="Priority"   value={priMap[action.priorityId]} />
          <Row label="Assigned"   value={userMap[action.assignedTo]} />
          <Row label="Due"        value={fmtDate(action.dueDate)} highlight={overdue} />
          <Row label="Completed"  value={fmtDate(action.completedAt)} />
          <Row label="Created"    value={fmtDateTime(action.createdAt)} />
          <Row label="Updated"    value={fmtDateTime(action.updatedAt)} />
          {action.itemId && (
            <div>
              <p className="text-xs text-foreground">Linked Item</p>
              <Link href={`/items/${action.itemId}`} className="font-medium text-primary hover:underline">
                Item #{action.itemId}{linkedItem?.title ? ` — ${linkedItem.title}` : ''}
              </Link>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Description */}
      {action.description && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Description</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-foreground whitespace-pre-wrap">{action.description}</p>
          </CardContent>
        </Card>
      )}

      {/* Actions */}
      <div className="flex gap-2">
        {canWrite && (
          <Link href={`/actions/${id}/edit`}>
            <Button variant="outline" size="sm">Edit</Button>
          </Link>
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
