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
import { ArrowLeft } from 'lucide-react'

// Human-readable field name map for history diffs
const FIELD_LABELS: Record<string, string> = {
  title:       'Title',
  description: 'Description',
  itemTypeId:  'Type',
  categoryId:  'Category',
  statusId:    'Status',
  priorityId:  'Priority',
  impactId:    'Impact',
  assignedTo:  'Assigned To',
  dueDate:     'Due Date',
  teamId:      'Team',
  areaId:      'Area',
  updatedBy:   'Updated By',
}

function buildLookupMap(arr: any[]): Record<number, string> {
  const m: Record<number, string> = {}
  for (const x of arr ?? []) m[x.id] = x.label ?? x.name ?? x.email ?? String(x.id)
  return m
}

function buildUserMap(arr: any[]): Record<number, string> {
  const m: Record<number, string> = {}
  for (const x of arr ?? []) {
    m[x.id] = `${x.firstName ?? ''} ${x.lastName ?? x.email ?? ''}`.trim() || x.email
  }
  return m
}

export default function ItemDetailPage() {
  const { id } = useParams<{ id: string }>()
  const router = useRouter()

  const { status: authStatus, user: authUser } = useAuth() as any
  const canWrite  = authUser ? hasRole(authUser.roleCode, 'contributor') : false
  const canDelete = authUser ? hasRole(authUser.roleCode, 'manager') : false

  const { status, data, error } = useQuery(() => api.items.get(Number(id)), [id])
  const { data: histData }     = useQuery(() => api.items.history(Number(id)), [id])

  // Lookups — all run in parallel via separate useQuery calls
  const { data: typesData }    = useQuery(() => api.lookups.itemTypes(), [])
  const { data: catsData }     = useQuery(() => api.lookups.categories(), [])
  const { data: priData }      = useQuery(() => api.lookups.priorities(), [])
  const { data: impData }      = useQuery(() => api.lookups.impacts(), [])
  const { data: statusData }   = useQuery(() => api.lookups.statuses('item'), [])
  const { data: usersData }    = useQuery(() => api.lookups.users(), [])

  if (status === 'loading' || status === 'idle') {
    return <div className="text-sm text-muted-foreground">Loading…</div>
  }
  if (status === 'error') {
    return <div className="text-sm text-destructive">Error: {error}</div>
  }

  const item     = (data as any)?.data ?? {}
  const history: any[] = (histData as any)?.data ?? []

  // Build ID → label maps
  const typeMap   = buildLookupMap((typesData  as any)?.data)
  const catMap    = buildLookupMap((catsData   as any)?.data)
  const priMap    = buildLookupMap((priData    as any)?.data)
  const impMap    = buildLookupMap((impData    as any)?.data)
  const statMap   = buildLookupMap((statusData as any)?.data)
  const userMap   = buildUserMap  ((usersData  as any)?.data)

  // Resolver for history diffs (field + raw value → readable string)
  function resolveValue(field: string, val: any): string {
    if (val === null || val === undefined) return '—'
    if (field === 'itemTypeId') return typeMap[val] ?? String(val)
    if (field === 'categoryId') return catMap[val]  ?? String(val)
    if (field === 'priorityId') return priMap[val]  ?? String(val)
    if (field === 'impactId')   return impMap[val]  ?? String(val)
    if (field === 'statusId')   return statMap[val] ?? String(val)
    if (field === 'assignedTo' || field === 'updatedBy') return userMap[val] ?? String(val)
    return String(val)
  }

  return (
    <div className="space-y-5 max-w-3xl">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="sm" onClick={() => router.back()}>
          <ArrowLeft className="h-4 w-4 mr-1" /> Back
        </Button>
        <h1 className="text-xl font-semibold flex-1 truncate">{item.title}</h1>
        <Badge variant="outline">{statMap[item.statusId] ?? item.statusId}</Badge>
      </div>

      <Card>
        <CardContent className="pt-5 grid grid-cols-2 gap-x-8 gap-y-3 text-sm">
          <Row label="Type"     value={typeMap[item.itemTypeId]} />
          <Row label="Category" value={catMap[item.categoryId]} />
          <Row label="Priority" value={priMap[item.priorityId]} />
          <Row label="Impact"   value={impMap[item.impactId]} />
          <Row label="Due"      value={fmtDate(item.dueDate)} highlight={isOverdue(item.dueDate)} />
          <Row label="Assigned" value={userMap[item.assignedTo]} />
          <Row label="Created"  value={fmtDateTime(item.createdAt)} />
          <Row label="Updated"  value={fmtDateTime(item.updatedAt)} />
        </CardContent>
      </Card>

      {item.description && (
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm">Description</CardTitle></CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground whitespace-pre-wrap">{item.description}</p>
          </CardContent>
        </Card>
      )}

      <div className="flex gap-2">
        {canWrite && (
          <Link href={`/items/${id}/edit`}>
            <Button variant="outline" size="sm">Edit</Button>
          </Link>
        )}
      </div>

      {/* Audit history */}
      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-sm">History</CardTitle></CardHeader>
        <CardContent className="space-y-1">
          {history.length === 0 && <p className="text-xs text-muted-foreground">No history yet.</p>}
          {history.map((h: any, i: number) => {
            let diffParts: string[] = []
            if (h.diff) {
              try {
                const parsed = typeof h.diff === 'string' ? JSON.parse(h.diff) : h.diff
                diffParts = Object.entries(parsed).map(([field, change]) => {
                  const [oldVal, newVal] = change as [any, any]
                  const label = FIELD_LABELS[field] ?? field
                  return `${label}: ${resolveValue(field, oldVal)} → ${resolveValue(field, newVal)}`
                })
              } catch {
                diffParts = [String(h.diff)]
              }
            }
            return (
              <div key={i} className="flex gap-2 text-xs py-1 border-b border-border/30 last:border-0">
                <span className="text-muted-foreground w-36 shrink-0">{fmtDateTime(h.changedAt ?? h.createdAt)}</span>
                <span className="font-medium w-16 shrink-0">{h.action}</span>
                <span className="text-muted-foreground">{diffParts.join(' · ') || ''}</span>
              </div>
            )
          })}
        </CardContent>
      </Card>
    </div>
  )
}

function Row({ label, value, highlight }: { label: string; value?: string | null; highlight?: boolean }) {
  return (
    <div>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className={`font-medium ${highlight ? 'text-destructive' : ''}`}>{value ?? '—'}</p>
    </div>
  )
}
