import { useQuery } from '@/hooks/use-api'
import { api, listAllBenefits, unwrapList, unwrapRecord} from '@/lib/api'
import { fmtDateTime, fmtDate, isOverdue, hasRole } from '@/lib/utils'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { ArrowLeft } from 'lucide-react'
import { ArchiveButton } from '@/components/shared/archive-button'
import { useAuth } from '@/lib/auth-context'
import { Link, useNavigate, useParams } from 'react-router-dom'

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

function buildLookupMap(arr: Record<string, unknown>[]): Record<number, string> {
  const m: Record<number, string> = {}
  for (const x of arr ?? []) m[x.id as number] = String(x.label ?? x.name ?? x.email ?? String(x.id))
  return m
}

function buildUserMap(arr: Record<string, unknown>[]): Record<number, string> {
  const m: Record<number, string> = {}
  for (const x of arr ?? []) {
    m[x.id as number] = `${x.firstName ?? ''} ${x.lastName ?? x.email ?? ''}`.trim() || String(x.email ?? "")
  }
  return m
}

export default function ItemDetailPage() {
  const id = useParams().id
  const router = useNavigate()

  const auth    = useAuth()
  const authUser = auth.status === 'authenticated' ? auth.user : null
  const canWrite  = authUser ? hasRole(authUser.roleCode, 'contributor') : false
  const canArchive = authUser ? hasRole(authUser.roleCode, 'manager') : false

  const { status, data, error } = useQuery(() => api.items.get(Number(id)), [id])
  const { data: histData }     = useQuery(() => api.items.history(Number(id)), [id])

  // Lookups — all run in parallel via separate useQuery calls
  const { data: typesData }    = useQuery(() => api.lookups.itemTypes(), [])
  const { data: catsData }     = useQuery(() => api.lookups.categories(), [])
  const { data: priData }      = useQuery(() => api.lookups.priorities(), [])
  const { data: impData }      = useQuery(() => api.lookups.impacts(), [])
  const { data: statusData }   = useQuery(() => api.lookups.statuses('item'), [])
  const { data: usersData }    = useQuery(() => api.lookups.users(), [])
  const { data: likeData }     = useQuery(() => api.lookups.likelihoods(), [])
  const { status: benefitsStatus, data: benefitsData } = useQuery(
    () => listAllBenefits(Number(id)),
    [id],
  )
  const { data: benefitTypesData } = useQuery(() => api.lookups.benefitTypes(), [])

  if (status === 'loading' || status === 'idle') {
    return <div className="text-sm text-foreground">Loading…</div>
  }
  if (status === 'error') {
    return <div className="text-sm text-destructive">Error: {error}</div>
  }

  const item     = unwrapRecord(data) ?? {}
  const history: Record<string, unknown>[] = unwrapList(histData)

  // Build ID → label maps
  const typeMap   = buildLookupMap(unwrapList(typesData ))
  const catMap    = buildLookupMap(unwrapList(catsData  ))
  const priMap    = buildLookupMap(unwrapList(priData   ))
  const impMap    = buildLookupMap(unwrapList(impData   ))
  const statMap   = buildLookupMap(unwrapList(statusData))
  const userMap   = buildUserMap  (unwrapList(usersData ))
  const likeMap   = buildLookupMap(unwrapList(likeData))
  const benefitTypeMap = buildLookupMap(unwrapList(benefitTypesData))
  const benefitRows = unwrapList(benefitsData)

  // Resolver for history diffs (field + raw value → readable string)
  function resolveValue(field: string, val: unknown): string {
    if (val === null || val === undefined) return '—'
    if (field === 'itemTypeId') return typeMap[val as number] ?? String(val)
    if (field === 'categoryId') return catMap[val as number]  ?? String(val)
    if (field === 'priorityId') return priMap[val as number]  ?? String(val)
    if (field === 'impactId')   return impMap[val as number]  ?? String(val)
    if (field === 'statusId')   return statMap[val as number] ?? String(val)
    if (field === 'assignedTo' || field === 'updatedBy') return userMap[val as number] ?? String(val)
    return String(val)
  }

  return (
    <div className="space-y-5 max-w-3xl">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="sm" onClick={() => router(-1)}>
          <ArrowLeft className="h-4 w-4 mr-1" /> Back
        </Button>
        <h1 className="text-xl font-semibold flex-1 truncate">{String(item.title ?? "")}</h1>
        <Badge variant="outline">{statMap[item.statusId as number] ?? item.statusId}</Badge>
      </div>

      <Card>
        <CardContent className="pt-5 grid grid-cols-2 gap-x-8 gap-y-3 text-sm">
          <Row label="Type"     value={typeMap[item.itemTypeId as number]} />
          <Row label="Category" value={catMap[item.categoryId as number]} />
          <Row label="Priority" value={priMap[item.priorityId as number]} />
          <Row label="Impact"   value={impMap[item.impactId as number]} />
          <Row label="Likelihood" value={likeMap[item.likelihoodId as number]} />
          <Row label="Risk score" value={item.riskScore == null ? undefined : String(item.riskScore)} />
          <Row label="Due"      value={fmtDate(String(item.dueDate ?? ""))} highlight={isOverdue(item.dueDate as string)} />
          <Row label="Assigned" value={userMap[item.assignedTo as number]} />
          <Row label="Created"  value={fmtDateTime(String(item.createdAt ?? ""))} />
          <Row label="Updated"  value={fmtDateTime(String(item.updatedAt ?? ""))} />
        </CardContent>
      </Card>

      {!!item.description && (
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm">Description</CardTitle></CardHeader>
          <CardContent>
            <p className="text-sm text-foreground whitespace-pre-wrap">{String(item.description ?? "")}</p>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader className="pb-2 flex flex-row items-center justify-between">
          <CardTitle className="text-sm">Benefits</CardTitle>
          {canWrite && (
            <Link to={`/benefits/new?itemId=${id}`}>
              <Button variant="outline" size="sm">Add benefit</Button>
            </Link>
          )}
        </CardHeader>
        <CardContent className="space-y-2">
          {benefitsStatus === 'error' && <p className="text-sm text-destructive">Failed to load.</p>}
          {benefitsStatus === 'success' && benefitRows.length === 0 && (
            <p className="text-xs text-foreground">No benefits recorded.</p>
          )}
          {benefitRows.map((b) => (
            <div key={String(b.id ?? '')} className="flex items-center justify-between gap-3 text-sm">
              <Link to={`/benefits/${b.id}`} className="hover:text-primary">
                {benefitTypeMap[Number(b.benefitTypeId ?? 0)] || String(b.description ?? `Benefit #${String(b.id ?? '')}`)}
              </Link>
              <span className="text-xs text-foreground">
                Actual {b.actualValue != null ? String(b.actualValue) : '—'} / Target {b.targetValue != null ? String(b.targetValue) : '—'}
              </span>
            </div>
          ))}
        </CardContent>
      </Card>

      <div className="flex gap-2">
        {canWrite && (
          <Link to={`/items/${id}/edit`}>
            <Button variant="outline" size="sm">Edit</Button>
          </Link>
        )}
        {canArchive && (
          <ArchiveButton noun="item" archive={() => api.items.archive(Number(id))} onDone={() => router('/items')} />
        )}
      </div>

      {/* Audit history */}
      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-sm">History</CardTitle></CardHeader>
        <CardContent className="space-y-1">
          {history.length === 0 && <p className="text-xs text-foreground">No history yet.</p>}
          {history.map((h: Record<string, unknown>, i: number) => {
            let diffParts: string[] = []
            if (h.diff) {
              try {
                const parsed = typeof h.diff === 'string' ? JSON.parse(h.diff) : h.diff
                diffParts = Object.entries(parsed).map(([field, change]) => {
                  const [oldVal, newVal] = change as [unknown, unknown]
                  const label = FIELD_LABELS[field] ?? field
                  return `${label}: ${resolveValue(field, oldVal)} → ${resolveValue(field, newVal)}`
                })
              } catch {
                diffParts = [String(h.diff)]
              }
            }
            return (
              <div key={i} className="flex gap-2 text-xs py-1 border-b border-border/30 last:border-0">
                <span className="text-foreground w-36 shrink-0">{fmtDateTime(String(h.changedAt ?? h.createdAt ?? ""))}</span>
                <span className="font-medium w-16 shrink-0">{String(h.action ?? "")}</span>
                <span className="text-foreground">{diffParts.join(' · ') || ''}</span>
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
      <p className="text-xs text-foreground">{label}</p>
      <p className={`font-medium ${highlight ? 'text-destructive' : ''}`}>{value ?? '—'}</p>
    </div>
  )
}
