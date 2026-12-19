import { useQuery } from '@/hooks/use-api'
import { api, listAllBenefits, unwrapList, unwrapRecord} from '@/lib/api'
import { fmtDateTime, fmtDate, isOverdue, hasRole } from '@/lib/utils'
import { auditActionLabel } from '@/lib/audit-actions'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { ArrowLeft } from 'lucide-react'
import { ArchiveButton } from '@/components/shared/archive-button'
import { useAuth } from '@/lib/auth-context'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ACTION_DONE_STATUSES, ITEM_DONE_STATUSES } from '@kaizen/shared'

// Human-readable field name map for history diffs
const FIELD_LABELS: Record<string, string> = {
  title:       'Title',
  description: 'Description',
  itemTypeId:  'Type',
  categoryId:  'Category',
  statusId:    'Status',
  priorityId:  'Priority',
  impactId:    'Impact',
  likelihoodId:'Likelihood',
  riskScore:   'Risk Score',
  status:      'Status',
  assignedTo:  'Assigned To',
  dueDate:     'Due Date',
  teamId:      'Team',
  areaId:      'Area',
  updatedBy:   'Updated By',
}

const DATE_FIELDS = new Set(['dueDate', 'closedAt', 'resolvedAt', 'acceptedAt', 'startedAt', 'verifiedAt'])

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
  // Every status (all entity types) so linked actions, RCAs and A3s show labels.
  const { data: allStatusData } = useQuery(() => api.lookups.statuses(''), [])
  const { status: actionsStatus, data: actionsData } = useQuery(
    () => api.actions.list({ itemId: Number(id), pageSize: 100, sort: 'dueDate', order: 'asc' }),
    [id],
  )
  const { status: rcaStatus, data: rcaData } = useQuery(
    () => api.rca.list({ itemId: Number(id), pageSize: 100 }),
    [id],
  )
  const { status: a3Status, data: a3Data } = useQuery(
    () => api.a3.list({ itemId: Number(id), pageSize: 100 }),
    [id],
  )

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
  const allStatusMap = buildLookupMap(unwrapList(allStatusData))
  // Item status code → label, for STATUS_CHANGE rows (their diff holds codes).
  const statusCodeLabel: Record<string, string> = {}
  const itemStatusCode: Record<number, string> = {}
  for (const s of unwrapList(statusData) as Record<string, unknown>[]) {
    statusCodeLabel[String(s.code ?? '')] = String(s.label ?? s.code ?? '')
    itemStatusCode[s.id as number] = String(s.code ?? '')
  }
  const itemDone = ITEM_DONE_STATUSES.includes(itemStatusCode[item.statusId as number] ?? '')
  const actionRows: Record<string, unknown>[] = unwrapList(actionsData)
  const rcaRows:    Record<string, unknown>[] = unwrapList(rcaData)
  const a3Rows:     Record<string, unknown>[] = unwrapList(a3Data)

  // Resolver for history diffs (field + raw value → readable string)
  function resolveValue(field: string, val: unknown): string {
    if (val === null || val === undefined) return '—'
    if (field === 'itemTypeId') return typeMap[val as number] ?? String(val)
    if (field === 'categoryId') return catMap[val as number]  ?? String(val)
    if (field === 'priorityId') return priMap[val as number]  ?? String(val)
    if (field === 'impactId')   return impMap[val as number]  ?? String(val)
    if (field === 'statusId')   return statMap[val as number] ?? String(val)
    if (field === 'status')     return statusCodeLabel[String(val)] ?? String(val)
    if (field === 'likelihoodId') return likeMap[val as number] ?? String(val)
    if (field === 'assignedTo' || field === 'updatedBy') return userMap[val as number] ?? String(val)
    if (DATE_FIELDS.has(field)) return fmtDate(String(val)) || String(val)
    return String(val)
  }

  return (
    <div className="space-y-5 max-w-3xl">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="sm" onClick={() => router(-1)}>
          <ArrowLeft className="h-4 w-4 mr-1" /> Back
        </Button>
        <h1 className="text-xl font-semibold flex-1 truncate">
          {!!item.refNumber && (
            <span className="font-mono text-sm text-foreground mr-2">{String(item.refNumber)}</span>
          )}
          {String(item.title ?? "")}
        </h1>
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
          <Row label="Reference" value={item.refNumber ? String(item.refNumber) : undefined} />
          <Row label="Due"      value={fmtDate(String(item.dueDate ?? ""))} highlight={isOverdue(item.dueDate as string) && !itemDone} />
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

      <Card>
        <CardHeader className="pb-2 flex flex-row items-center justify-between">
          <CardTitle className="text-sm">Actions</CardTitle>
          {canWrite && !item.archivedAt && (
            <Link to={`/actions/new?itemId=${id}`}>
              <Button variant="outline" size="sm">Add action</Button>
            </Link>
          )}
        </CardHeader>
        <CardContent className="space-y-2">
          {actionsStatus === 'error' && <p className="text-sm text-destructive">Failed to load.</p>}
          {actionsStatus === 'success' && actionRows.length === 0 && (
            <p className="text-xs text-foreground">No actions linked to this item.</p>
          )}
          <MoreRows shown={actionRows.length} total={listTotal(actionsData)} href={`/actions?itemId=${id}`} />
          {actionRows.map((a) => {
            const done = ACTION_DONE_STATUSES.includes(String(a.statusCode ?? ''))
            const late = !done && isOverdue(a.dueDate as string)
            return (
              <div key={String(a.id ?? '')} className="flex items-center justify-between gap-3 text-sm">
                <Link to={`/actions/${a.id}`} className="hover:text-primary truncate">{String(a.title ?? '')}</Link>
                <span className="flex items-center gap-2 shrink-0">
                  <Badge variant="outline" className="text-xs">
                    {String(a.statusLabel ?? allStatusMap[a.statusId as number] ?? a.statusCode ?? '—')}
                  </Badge>
                  <span className={`text-xs ${late ? 'text-destructive' : 'text-foreground'}`}>
                    {a.dueDate ? fmtDate(String(a.dueDate)) : '—'}
                  </span>
                </span>
              </div>
            )
          })}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-sm">Root cause analyses</CardTitle></CardHeader>
        <CardContent className="space-y-2">
          {rcaStatus === 'error' && <p className="text-sm text-destructive">Failed to load.</p>}
          {rcaStatus === 'success' && rcaRows.length === 0 && (
            <p className="text-xs text-foreground">No RCA records linked to this item.</p>
          )}
          <MoreRows shown={rcaRows.length} total={listTotal(rcaData)} href={`/rca?itemId=${id}`} />
          {rcaRows.map((r) => (
            <div key={String(r.id ?? '')} className="flex items-center justify-between gap-3 text-sm">
              <Link to={`/rca/${r.id}`} className="hover:text-primary truncate">
                {String(r.name ?? r.problemStatement ?? `RCA #${String(r.id ?? '')}`)}
              </Link>
              <Badge variant="outline" className="text-xs shrink-0">{allStatusMap[r.statusId as number] ?? '—'}</Badge>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-sm">A3 reports</CardTitle></CardHeader>
        <CardContent className="space-y-2">
          {a3Status === 'error' && <p className="text-sm text-destructive">Failed to load.</p>}
          {a3Status === 'success' && a3Rows.length === 0 && (
            <p className="text-xs text-foreground">No A3 reports linked to this item.</p>
          )}
          <MoreRows shown={a3Rows.length} total={listTotal(a3Data)} href={`/a3?itemId=${id}`} />
          {a3Rows.map((r) => (
            <div key={String(r.id ?? '')} className="flex items-center justify-between gap-3 text-sm">
              <Link to={`/a3/${r.id}`} className="hover:text-primary truncate">
                {String(r.title ?? `A3 #${String(r.id ?? '')}`)}
              </Link>
              <Badge variant="outline" className="text-xs shrink-0">{allStatusMap[r.statusId as number] ?? '—'}</Badge>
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
          {history.length > 0 && (
            <div className="flex gap-2 text-xs font-medium text-foreground pb-1 border-b border-border/60">
              <span className="w-36 shrink-0">When</span>
              <span className="w-28 shrink-0">Action</span>
              <span className="w-32 shrink-0">By</span>
              <span>Change</span>
            </div>
          )}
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
            const actionCode = String(h.action ?? '')
            const by = String(h.changedByName ?? '').trim()
              || userMap[h.changedBy as number]
              || (h.changedBy != null ? `User #${String(h.changedBy)}` : '—')
            return (
              <div key={i} className="flex gap-2 text-xs py-1 border-b border-border/30 last:border-0">
                <span className="text-foreground w-36 shrink-0">{fmtDateTime(String(h.changedAt ?? h.createdAt ?? ""))}</span>
                <span className="font-medium w-28 shrink-0">{auditActionLabel(actionCode)}</span>
                <span className="text-foreground w-32 shrink-0 truncate" title={by}>{by}</span>
                <span className="text-foreground">
                  {diffParts.join(' · ') || ''}
                  {!!h.note && (
                    <span className="block italic">Note: {String(h.note)}</span>
                  )}
                </span>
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

/** The list response's pagination total, or null when it has none. */
function listTotal(res: unknown): number | null {
  const total = (res as { pagination?: { total?: unknown } } | null | undefined)?.pagination?.total
  return total == null ? null : Number(total)
}

/** "Showing 100 of N — View all" when a panel shows only the first page of linked records. */
function MoreRows({ shown, total, href }: { shown: number; total: number | null; href: string }) {
  if (total == null || total <= shown) return null
  return (
    <p className="text-xs text-foreground">
      Showing {shown} of {total} — <Link to={href} className="underline hover:text-primary">View all</Link>
    </p>
  )
}
