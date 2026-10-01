import { useQuery } from '@/hooks/use-api'
import { api, unwrapList, unwrapRecord } from '@/lib/api'
import { fmtDateTime, fmtDate, isOverdue } from '@/lib/utils'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import {
  ClipboardList, CheckSquare, AlertTriangle, Activity,
  BarChart2, Users, Calendar, Zap,
} from 'lucide-react'
import { Link } from 'react-router-dom'

// ─── Helpers ─────────────────────────────────────────────────────────────────
function buildMap(arr: Record<string, unknown>[]): Record<number, string> {
  const m: Record<number, string> = {}
  for (const x of arr ?? []) m[x.id as number] = String(x.label ?? x.name ?? x.email ?? x.id)
  return m
}
function buildUserMap(arr: Record<string, unknown>[]): Record<number, string> {
  const m: Record<number, string> = {}
  for (const x of arr ?? []) {
    m[x.id as number] = `${x.firstName ?? ''} ${x.lastName ?? ''}`.trim() || String(x.email ?? x.id)
  }
  return m
}

// Pretty entity-type label for recent activity
const ENTITY_LABELS: Record<string, string> = {
  item:              'Item',
  action:            'Action',
  kaizen_event:      'Kaizen Event',
  vsm_map:           'VSM Map',
  kpi:               'KPI',
  rca:               'RCA',
  audit_run:         'Audit',
  a3_report:         'A3 Report',
  benefit:           'Benefit',
  waste_observation: 'Waste',
  user:              'User',
  tenant:            'Tenant',
}

// ─── Stat card ───────────────────────────────────────────────────────────────
function StatCard({
  title, value, sub, icon: Icon, href, highlight,
}: {
  title: string
  value: number | string
  sub?: string
  icon: React.ElementType
  href?: string
  highlight?: boolean
}) {
  const inner = (
    <Card className={highlight ? 'border-destructive/50' : ''}>
      <CardContent className="pt-5 pb-4 flex items-start gap-4">
        <div className={`p-2 rounded-md ${highlight ? 'bg-destructive/15' : 'bg-primary/10'}`}>
          <Icon className={`h-5 w-5 ${highlight ? 'text-destructive' : 'text-primary'}`} />
        </div>
        <div>
          <p className="text-2xl font-bold leading-none">{value}</p>
          <p className="text-sm text-foreground mt-1">{title}</p>
          {sub && <p className="text-xs text-foreground mt-0.5">{sub}</p>}
        </div>
      </CardContent>
    </Card>
  )
  return href ? <Link to={href}>{inner}</Link> : inner
}

// ─── Main page ────────────────────────────────────────────────────────────────
export default function DashboardPage() {
  const { status, data, error } = useQuery(() => api.dashboard.overview(), [])
  const { data: statusData }    = useQuery(() => api.lookups.statuses('item'), [])
  const { data: usersData }     = useQuery(() => api.lookups.users(), [])
  const { data: typesData }     = useQuery(() => api.lookups.itemTypes(), [])
  const { data: catsData }      = useQuery(() => api.lookups.categories(), [])
  const { data: priData }       = useQuery(() => api.lookups.priorities(), [])
  const { data: impData }       = useQuery(() => api.lookups.impacts(), [])

  if (status === 'loading' || status === 'idle') {
    return <div className="text-sm text-foreground">Loading dashboard…</div>
  }
  if (status === 'error') {
    return <div className="text-sm text-destructive">Failed to load: {error}</div>
  }

  const d = unwrapRecord(data)

  // API field names (correct)
  const myItems        = (d.myItems        as Record<string, unknown>[]) ?? []
  const openByType     = (d.openByType     as Record<string, unknown>[]) ?? []
  const overdueActions = (d.overdueActions as Record<string, unknown>[]) ?? []
  const recentActivity = (d.recentActivity as Record<string, unknown>[]) ?? []
  const byStatus       = (d.itemsByStatus  as Record<string, unknown>[]) ?? []
  const teamWorkload   = (d.teamWorkload   as Record<string, unknown>[]) ?? []
  const upcomingDue    = (d.upcomingDueDates as Record<string, unknown>[]) ?? []
  const latestKaizen   = (d.latestEvents   as Record<string, unknown>[]) ?? []

  // Lookup maps
  const statMap = buildMap    (unwrapList(statusData))
  const userMap = buildUserMap(unwrapList(usersData ))
  const typeMap = buildMap    (unwrapList(typesData ))
  const catMap  = buildMap    (unwrapList(catsData  ))
  const priMap  = buildMap    (unwrapList(priData   ))
  const impMap  = buildMap    (unwrapList(impData   ))

  // Resolve a diff field value to a human-readable label
  function resolveDiffValue(field: string, val: unknown): string {
    if (val === null || val === undefined) return '—'
    if (field === 'itemTypeId') return typeMap[val as number]  ?? String(val)
    if (field === 'categoryId') return catMap[val as number]   ?? String(val)
    if (field === 'priorityId') return priMap[val as number]   ?? String(val)
    if (field === 'impactId')   return impMap[val as number]   ?? String(val)
    if (field === 'statusId')   return statMap[val as number]  ?? String(val)
    if (field === 'assignedTo' || field === 'updatedBy' || field === 'changedBy') return userMap[val as number] ?? String(val)
    return String(val)
  }

  // Human-readable field label
  const DIFF_FIELD_LABELS: Record<string, string> = {
    title:       'Title',
    description: 'Description',
    itemTypeId:  'Type',
    categoryId:  'Category',
    statusId:    'Status',
    priorityId:  'Priority',
    impactId:    'Impact',
    assignedTo:  'Assigned',
    dueDate:     'Due',
    teamId:      'Team',
    areaId:      'Area',
    updatedBy:   'Updated by',
  }

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-semibold">Overview</h1>

      {/* ── Stat row ── */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <StatCard
          title="My open items"
          value={Number(d.myOpenItemCount ?? myItems.length)}
          icon={ClipboardList}
          href="/items?mine=1"
        />
        <StatCard
          title="Overdue actions"
          value={Number(d.overdueActionCount ?? overdueActions.length)}
          icon={AlertTriangle}
          href="/actions?overdue=1"
          highlight={Number(d.overdueActionCount ?? overdueActions.length) > 0}
        />
        <StatCard
          title="Open by type"
          value={openByType.reduce((s: number, r: Record<string, unknown>) => s + Number(r.total), 0)}
          sub="total open items"
          icon={BarChart2}
          href="/items"
        />
        <StatCard
          title="Active kaizen events"
          value={Number(d.activeKaizenCount ?? latestKaizen.length)}
          icon={Zap}
          href="/kaizen"
        />
      </div>

      {/* ── Middle row ── */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">

        {/* My items */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2">
              <ClipboardList className="h-4 w-4 text-primary" /> My Items
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-1">
            {myItems.length === 0 && (
              <p className="text-xs text-foreground">No open items assigned to you.</p>
            )}
            {myItems.slice(0, 8).map((item: Record<string, unknown>) => (
              <Link
                key={String(item.id ?? "")}
                to={`/items/${item.id}`}
                className="flex items-center justify-between text-sm py-1 px-2 rounded hover:bg-accent"
              >
                <span className="truncate flex-1">{String(item.title ?? "")}</span>
                <Badge variant="outline" className="ml-2 shrink-0 text-xs">
                  {statMap[item.statusId as number] ?? '—'}
                </Badge>
              </Link>
            ))}
            {myItems.length > 8 && (
              <Link to="/items?mine=1" className="block text-xs text-primary mt-1 px-2">
                +{myItems.length - 8} more →
              </Link>
            )}
          </CardContent>
        </Card>

        {/* Overdue actions */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2">
              <CheckSquare className="h-4 w-4 text-destructive" /> Overdue Actions
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-1">
            {overdueActions.length === 0 && (
              <p className="text-xs text-foreground">No overdue actions.</p>
            )}
            {overdueActions.slice(0, 8).map((a: Record<string, unknown>) => (
              <Link
                key={String(a.id ?? "")}
                to={`/actions/${a.id}`}
                className="flex items-center justify-between text-sm py-1 px-2 rounded hover:bg-accent"
              >
                <span className="truncate flex-1">{String(a.title ?? "")}</span>
                <span className="text-xs text-destructive ml-2 shrink-0">
                  {fmtDate(String(a.dueDate ?? ""))}
                </span>
              </Link>
            ))}
          </CardContent>
        </Card>
      </div>

      {/* ── Bottom row ── */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">

        {/* Items by status */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2">
              <Activity className="h-4 w-4 text-primary" /> Items by Status
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-1">
            {byStatus.length === 0 && (
              <p className="text-xs text-foreground">No data.</p>
            )}
            {byStatus.map((row: Record<string, unknown>) => (
              <div key={String(row.statusId ?? "")} className="flex justify-between text-sm py-0.5">
                <span className="text-foreground">
                  {statMap[row.statusId as number] ?? `Status ${row.statusId}`}
                </span>
                <span className="font-medium">{String(row.total ?? "")}</span>
              </div>
            ))}
          </CardContent>
        </Card>

        {/* Team workload */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2">
              <Users className="h-4 w-4 text-primary" /> Team Workload
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-1">
            {teamWorkload.length === 0 && (
              <p className="text-xs text-foreground">No data.</p>
            )}
            {teamWorkload.slice(0, 8).map((row: Record<string, unknown>) => (
              <div key={String(row.assignedTo ?? "")} className="flex justify-between text-sm py-0.5">
                <span className="text-foreground truncate">
                  {userMap[row.assignedTo as number] ?? `User ${row.assignedTo}`}
                </span>
                <span className="font-medium ml-2 shrink-0">{String(row.total ?? "")}</span>
              </div>
            ))}
          </CardContent>
        </Card>

        {/* Upcoming due dates */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2">
              <Calendar className="h-4 w-4 text-primary" /> Upcoming Due
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-1">
            {upcomingDue.length === 0 && (
              <p className="text-xs text-foreground">Nothing due soon.</p>
            )}
            {upcomingDue.slice(0, 7).map((item: Record<string, unknown>) => (
              <Link
                key={String(item.id ?? "")}
                to={`/items/${item.id}`}
                className="flex items-center justify-between text-sm py-0.5 px-1 rounded hover:bg-accent"
              >
                <span className="truncate flex-1">{String(item.title ?? "")}</span>
                <span className={`text-xs ml-2 shrink-0 ${isOverdue(item.dueDate as string) ? 'text-destructive' : 'text-foreground'}`}>
                  {fmtDate(String(item.dueDate ?? ""))}
                </span>
              </Link>
            ))}
          </CardContent>
        </Card>
      </div>

      {/* ── Recent activity ── */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm flex items-center gap-2">
            <Activity className="h-4 w-4 text-primary" /> Recent Activity
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {/* Header row */}
          <div className="grid grid-cols-[160px_80px_160px_140px_1fr] gap-x-4 px-6 py-1.5 border-b border-border/60 text-xs font-medium text-foreground">
            <span>When</span>
            <span>Action</span>
            <span>Entity</span>
            <span>By</span>
            <span>Changed Fields</span>
          </div>
          <div>
            {recentActivity.length === 0 && (
              <p className="text-xs text-foreground px-6 py-3">No recent activity.</p>
            )}
            {recentActivity.slice(0, 15).map((entry: Record<string, unknown>, i: number) => {
              const entityLabel = ENTITY_LABELS[entry.entityType as string] ?? entry.entityType
              const who   = (entry.changedByName as string | null)?.trim() || userMap[entry.changedBy as number] || `User ${entry.changedBy}`
              const action = entry.action === 'INSERT' ? 'Created'
                           : entry.action === 'UPDATE' ? 'Updated'
                           : entry.action === 'DELETE' ? 'Deleted'
                           : entry.action

              // Build entity href
              const ENTITY_ROUTES: Record<string, (id: unknown) => string> = {
                item: (id) => `/items/${id}`,
                action: (id) => `/actions/${id}`,
                kaizen_event: (id) => `/kaizen/${id}`,
                rca: (id) => `/rca/${id}`,
                kpi: (id) => `/kpis/${id}/edit`,
                vsm_map: (id) => `/vsm/${id}/edit`,
                a3_report: (id) => `/a3/${id}`,
                benefit: (id) => `/benefits/${id}`,
                waste_observation: (id) => `/waste/${id}`,
                audit_run: (id) => `/audit/runs/${id}`,
              }
              const routeFor = ENTITY_ROUTES[entry.entityType as string]
              const entityHref = routeFor ? routeFor(entry.entityId) : null

              // Parse diff into field chips
              let diffChips: string[] = []
              if (entry.diff) {
                try {
                  const parsed = typeof entry.diff === 'string' ? JSON.parse(entry.diff) : entry.diff
                  diffChips = Object.entries(parsed)
                    .filter(([field]) => field !== 'updatedBy')  // skip internal bookkeeping field
                    .map(([field, change]) => {
                      const [oldVal, newVal] = change as [unknown, unknown]
                      const label = DIFF_FIELD_LABELS[field] ?? field.replace(/Id$/, '').replace(/([A-Z])/g, ' $1').trim()
                      const newResolved = resolveDiffValue(field, newVal)
                      const oldResolved = resolveDiffValue(field, oldVal)
                      if (oldVal === null || oldVal === undefined) return `${label}: ${newResolved}`
                      return `${label}: ${oldResolved} → ${newResolved}`
                    })
                } catch { /* ignore */ }
              }

              return (
                <div
                  key={i}
                  className="grid grid-cols-[160px_80px_160px_140px_1fr] gap-x-4 px-6 py-2 border-b border-border/30 last:border-0 text-xs hover:bg-accent/30 transition-colors items-start"
                >
                  {/* When */}
                  <span className="text-foreground">{fmtDateTime(String(entry.changedAt ?? ""))}</span>

                  {/* Action badge */}
                  <span className={`font-semibold ${
                    action === 'Created' ? 'text-primary'
                    : action === 'Deleted' ? 'text-destructive'
                    : 'text-foreground/70'
                  }`}>{String(action ?? '')}</span>

                  {/* Entity */}
                  {entityHref ? (
                    <Link to={entityHref} className="font-medium hover:text-primary transition-colors truncate">
                      {entry.entityName
                        ? <span className="truncate">{String(entry.entityName ?? "")}</span>
                        : <span className="text-foreground">{entityLabel} #{String(entry.entityId ?? "")}</span>
                      }
                    </Link>
                  ) : (
                    <span className="font-medium truncate">
                      {entry.entityName
                        ? <span className="truncate">{String(entry.entityName ?? "")}</span>
                        : <span className="text-foreground">{entityLabel} #{String(entry.entityId ?? "")}</span>
                      }
                    </span>
                  )}

                  {/* By */}
                  <span className="text-foreground truncate">{who}</span>

                  {/* Changed fields */}
                  <span className="flex flex-wrap gap-1">
                    {diffChips.length === 0 && action === 'Created' && (
                      <span className="text-foreground italic">new record</span>
                    )}
                    {diffChips.map((chip, ci) => (
                      <span key={ci} className="bg-muted/60 rounded px-1.5 py-0.5 text-foreground">
                        {chip}
                      </span>
                    ))}
                  </span>
                </div>
              )
            })}
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
