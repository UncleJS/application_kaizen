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

  if (status === 'loading' || status === 'idle') {
    return <div className="text-sm text-muted-foreground">Loading dashboard…</div>
  }
  if (status === 'error') {
    return <div className="text-sm text-destructive">Failed to load: {error}</div>
  }

  const d = (data as any)?.data ?? {}

  const myItems        = d.myItems        ?? []
  const openByType     = d.openByType     ?? []
  const overdueActions = d.overdueActions ?? []
  const recentActivity = d.recentActivity ?? []
  const byStatus       = d.byStatus       ?? []
  const teamWorkload   = d.teamWorkload   ?? []
  const upcomingDue    = d.upcomingDue    ?? []
  const latestKaizen   = d.latestKaizen   ?? []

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
          value={openByType.reduce((s: number, r: any) => s + Number(r.count), 0)}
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
                  {item.statusCode}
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
            {byStatus.map((row: any) => (
              <div key={row.statusCode} className="flex justify-between text-sm py-0.5">
                <span className="text-muted-foreground">{row.statusCode}</span>
                <span className="font-medium">{row.count}</span>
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
            {teamWorkload.slice(0, 8).map((row: any) => (
              <div key={row.userId} className="flex justify-between text-sm py-0.5">
                <span className="text-muted-foreground truncate">
                  {row.firstName ?? ''} {row.lastName ?? row.email}
                </span>
                <span className="font-medium ml-2 shrink-0">{row.openCount}</span>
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
        <CardContent>
          <div className="space-y-1">
            {recentActivity.length === 0 && (
              <p className="text-xs text-muted-foreground">No recent activity.</p>
            )}
            {recentActivity.slice(0, 10).map((entry: any, i: number) => (
              <div key={i} className="flex items-start gap-2 text-xs py-1 border-b border-border/30 last:border-0">
                <span className="text-muted-foreground shrink-0 w-36">{fmtDateTime(entry.createdAt)}</span>
                <span className="font-medium text-foreground/80 shrink-0">{entry.action}</span>
                <span className="text-muted-foreground truncate">{entry.entityType} #{entry.entityId}</span>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
