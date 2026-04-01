'use client'

import Link from 'next/link'
import { useQuery } from '@/hooks/use-api'
import { api } from '@/lib/api'
import { fmtDateTime, fmtDate, isOverdue } from '@/lib/utils'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import {
  ClipboardList, CheckSquare, AlertTriangle, Activity,
  BarChart2, Users, Calendar, Zap,
} from 'lucide-react'

// ─── Helpers ─────────────────────────────────────────────────────────────────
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

// Pretty entity-type label for recent activity
const ENTITY_LABELS: Record<string, string> = {
  item:         'Item',
  action:       'Action',
  kaizen_event: 'Kaizen Event',
  vsm_map:      'VSM Map',
  kpi:          'KPI',
  rca:          'RCA',
  audit:        'Audit',
  benefit:      'Benefit',
  waste:        'Waste',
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
          <p className="text-sm text-muted-foreground mt-1">{title}</p>
          {sub && <p className="text-xs text-muted-foreground mt-0.5">{sub}</p>}
        </div>
      </CardContent>
    </Card>
  )
  return href ? <Link href={href}>{inner}</Link> : inner
}

// ─── Main page ────────────────────────────────────────────────────────────────
export default function DashboardPage() {
  const { status, data, error } = useQuery(() => api.dashboard.overview(), [])
  const { data: statusData }    = useQuery(() => api.lookups.statuses('item'), [])
  const { data: usersData }     = useQuery(() => api.lookups.users(), [])

  if (status === 'loading' || status === 'idle') {
    return <div className="text-sm text-muted-foreground">Loading dashboard…</div>
  }
  if (status === 'error') {
    return <div className="text-sm text-destructive">Failed to load: {error}</div>
  }

  const d = (data as any)?.data ?? {}

  // API field names (correct)
  const myItems        = d.myItems        ?? []
  const openByType     = d.openByType     ?? []
  const overdueActions = d.overdueActions ?? []
  const recentActivity = d.recentActivity ?? []
  const byStatus       = d.itemsByStatus  ?? []   // was: d.byStatus
  const teamWorkload   = d.teamWorkload   ?? []
  const upcomingDue    = d.upcomingDueDates ?? []  // was: d.upcomingDue
  const latestKaizen   = d.latestEvents   ?? []   // was: d.latestKaizen

  // Lookup maps
  const statMap = buildMap    ((statusData as any)?.data)
  const userMap = buildUserMap((usersData  as any)?.data)

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-semibold">Overview</h1>

      {/* ── Stat row ── */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <StatCard
          title="My open items"
          value={myItems.filter((i: any) => !i.archivedAt).length}
          icon={ClipboardList}
          href="/items?mine=1"
        />
        <StatCard
          title="Overdue actions"
          value={overdueActions.length}
          icon={AlertTriangle}
          href="/actions?overdue=1"
          highlight={overdueActions.length > 0}
        />
        <StatCard
          title="Open by type"
          value={openByType.reduce((s: number, r: any) => s + Number(r.total), 0)}
          sub="total open items"
          icon={BarChart2}
          href="/items"
        />
        <StatCard
          title="Active kaizen events"
          value={latestKaizen.length}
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
              <p className="text-xs text-muted-foreground">No open items assigned to you.</p>
            )}
            {myItems.slice(0, 8).map((item: any) => (
              <Link
                key={item.id}
                href={`/items/${item.id}`}
                className="flex items-center justify-between text-sm py-1 px-2 rounded hover:bg-accent"
              >
                <span className="truncate flex-1">{item.title}</span>
                <Badge variant="outline" className="ml-2 shrink-0 text-xs">
                  {statMap[item.statusId] ?? '—'}
                </Badge>
              </Link>
            ))}
            {myItems.length > 8 && (
              <Link href="/items?mine=1" className="block text-xs text-primary mt-1 px-2">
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
              <p className="text-xs text-muted-foreground">No overdue actions.</p>
            )}
            {overdueActions.slice(0, 8).map((a: any) => (
              <Link
                key={a.id}
                href={`/actions?highlight=${a.id}`}
                className="flex items-center justify-between text-sm py-1 px-2 rounded hover:bg-accent"
              >
                <span className="truncate flex-1">{a.title}</span>
                <span className="text-xs text-destructive ml-2 shrink-0">
                  {fmtDate(a.dueDate)}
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
              <p className="text-xs text-muted-foreground">No data.</p>
            )}
            {byStatus.map((row: any) => (
              <div key={row.statusId} className="flex justify-between text-sm py-0.5">
                <span className="text-muted-foreground">
                  {statMap[row.statusId] ?? `Status ${row.statusId}`}
                </span>
                <span className="font-medium">{row.total}</span>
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
              <p className="text-xs text-muted-foreground">No data.</p>
            )}
            {teamWorkload.slice(0, 8).map((row: any) => (
              <div key={row.assignedTo} className="flex justify-between text-sm py-0.5">
                <span className="text-muted-foreground truncate">
                  {userMap[row.assignedTo] ?? `User ${row.assignedTo}`}
                </span>
                <span className="font-medium ml-2 shrink-0">{row.total}</span>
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
              <p className="text-xs text-muted-foreground">Nothing due soon.</p>
            )}
            {upcomingDue.slice(0, 7).map((item: any) => (
              <Link
                key={item.id}
                href={`/items/${item.id}`}
                className="flex items-center justify-between text-sm py-0.5 px-1 rounded hover:bg-accent"
              >
                <span className="truncate flex-1">{item.title}</span>
                <span className={`text-xs ml-2 shrink-0 ${isOverdue(item.dueDate) ? 'text-destructive' : 'text-muted-foreground'}`}>
                  {fmtDate(item.dueDate)}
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
          <div className="grid grid-cols-[160px_80px_160px_140px_1fr] gap-x-4 px-6 py-1.5 border-b border-border/60 text-xs font-medium text-muted-foreground">
            <span>When</span>
            <span>Action</span>
            <span>Entity</span>
            <span>By</span>
            <span>Changed Fields</span>
          </div>
          <div>
            {recentActivity.length === 0 && (
              <p className="text-xs text-muted-foreground px-6 py-3">No recent activity.</p>
            )}
            {recentActivity.slice(0, 15).map((entry: any, i: number) => {
              const entityLabel = ENTITY_LABELS[entry.entityType] ?? entry.entityType
              const who   = userMap[entry.changedBy] ?? `User ${entry.changedBy}`
              const action = entry.action === 'INSERT' ? 'Created'
                           : entry.action === 'UPDATE' ? 'Updated'
                           : entry.action === 'DELETE' ? 'Deleted'
                           : entry.action

              // Build entity href
              const ENTITY_ROUTES: Record<string, string> = {
                item: '/items', action: '/actions', kaizen_event: '/kaizen',
                vsm_map: '/vsm', kpi: '/kpis', rca: '/rca',
              }
              const basePath = ENTITY_ROUTES[entry.entityType]
              const entityHref = basePath ? `${basePath}/${entry.entityId}` : null

              // Parse diff into field chips
              let diffChips: string[] = []
              if (entry.diff) {
                try {
                  const parsed = typeof entry.diff === 'string' ? JSON.parse(entry.diff) : entry.diff
                  diffChips = Object.entries(parsed).map(([f, change]) => {
                    const [, newVal] = change as [any, any]
                    const label = f
                      .replace(/Id$/, '')
                      .replace(/([A-Z])/g, ' $1')
                      .replace(/^./, s => s.toUpperCase())
                      .trim()
                    return newVal !== null && newVal !== undefined ? `${label}: ${newVal}` : label
                  })
                } catch { /* ignore */ }
              }

              return (
                <div
                  key={i}
                  className="grid grid-cols-[160px_80px_160px_140px_1fr] gap-x-4 px-6 py-2 border-b border-border/30 last:border-0 text-xs hover:bg-accent/30 transition-colors items-start"
                >
                  {/* When */}
                  <span className="text-muted-foreground">{fmtDateTime(entry.changedAt)}</span>

                  {/* Action badge */}
                  <span className={`font-semibold ${
                    action === 'Created' ? 'text-primary'
                    : action === 'Deleted' ? 'text-destructive'
                    : 'text-foreground/70'
                  }`}>{action}</span>

                  {/* Entity */}
                  {entityHref ? (
                    <Link href={entityHref} className="font-medium hover:text-primary transition-colors">
                      {entityLabel} #{entry.entityId}
                    </Link>
                  ) : (
                    <span className="font-medium">{entityLabel} #{entry.entityId}</span>
                  )}

                  {/* By */}
                  <span className="text-muted-foreground truncate">{who}</span>

                  {/* Changed fields */}
                  <span className="flex flex-wrap gap-1">
                    {diffChips.length === 0 && action === 'Created' && (
                      <span className="text-muted-foreground italic">new record</span>
                    )}
                    {diffChips.map((chip, ci) => (
                      <span key={ci} className="bg-muted/60 rounded px-1.5 py-0.5 text-muted-foreground">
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
