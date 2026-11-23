import { useState } from 'react'
import { useQuery } from '@/hooks/use-api'
import { api, unwrapRecord } from '@/lib/api'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
  ResponsiveContainer,
  LineChart, Line, BarChart, Bar,
  XAxis, YAxis, Tooltip, CartesianGrid, Legend,
  PieChart, Pie, Cell,
} from 'recharts'

const TOOLTIP_STYLE = {
  background: 'hsl(var(--card))',
  border:     '1px solid hsl(var(--border))',
  color:      'hsl(var(--foreground))',
}
const AXIS_TICK = { fontSize: 11, fill: 'hsl(var(--chart-axis))' }

const COLORS = ['#4ade80', '#60a5fa', '#f59e0b', '#f87171', '#a78bfa', '#34d399', '#fb923c', '#818cf8']

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm">{title}</CardTitle>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  )
}

export default function StatsPage() {
  const [days, setDays] = useState(90)
  const { status, data, error } = useQuery(() => api.dashboard.stats(days), [days])

  if (status === 'loading' || status === 'idle') {
    return <div className="text-sm text-foreground">Loading stats…</div>
  }
  if (status === 'error') {
    return <div className="text-sm text-destructive">Failed to load: {error}</div>
  }

  const d = unwrapRecord(data) ?? {}

  const pipeline        = (d.pipeline        as Record<string, unknown>[]) ?? []
  const benefitRealised = (d.benefitRealised as Record<string, unknown>[]) ?? []
  const rcaThemes       = (d.rcaThemes       as Record<string, unknown>[]) ?? []
  const wasteHeatmap    = (d.wasteHeatmap    as Record<string, unknown>[]) ?? []
  const actionsHealth   = (d.actionsHealth   as Record<string, unknown>) ?? {}
  const sTrends         = (d.sTrends         as Record<string, unknown>[]) ?? []
  const ownerHealth     = (d.ownerHealth     as Record<string, unknown>[]) ?? []

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">Stats Dashboard</h1>
        <select
          className="text-sm border border-border rounded px-2 py-1 bg-card text-foreground"
          value={days}
          onChange={e => setDays(Number(e.target.value))}
        >
          <option value={30}>Last 30 days</option>
          <option value={90}>Last 90 days</option>
          <option value={180}>Last 180 days</option>
          <option value={365}>Last 365 days</option>
        </select>
      </div>

      {/* Pipeline trend */}
      <Section title="Item Pipeline (opened vs closed)">
        <ResponsiveContainer width="100%" height={220}>
          <LineChart data={pipeline}>
            <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--chart-grid))" />
            <XAxis dataKey="month" tick={AXIS_TICK} stroke="hsl(var(--chart-axis))" />
            <YAxis tick={AXIS_TICK} stroke="hsl(var(--chart-axis))" />
            <Tooltip contentStyle={TOOLTIP_STYLE} />
            <Legend />
            <Line type="monotone" dataKey="opened" stroke="#60a5fa" dot={false} />
            <Line type="monotone" dataKey="closed" stroke="#4ade80" dot={false} />
          </LineChart>
        </ResponsiveContainer>
      </Section>

      {/* Benefit realisation */}
      <Section title="Benefit Realisation (target vs actual)">
        {benefitRealised.length === 0
          ? <p className="text-xs text-foreground">No benefit data yet.</p>
          : (
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={benefitRealised}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--chart-grid))" />
              <XAxis dataKey="benefitType" tick={AXIS_TICK} stroke="hsl(var(--chart-axis))" />
              <YAxis tick={AXIS_TICK} stroke="hsl(var(--chart-axis))" />
              <Tooltip contentStyle={TOOLTIP_STYLE} />
              <Legend />
              <Bar dataKey="target" fill="#60a5fa" />
              <Bar dataKey="actual" fill="#4ade80" />
            </BarChart>
          </ResponsiveContainer>
        )}
      </Section>

      {/* Row: RCA themes + Waste heatmap */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Section title="RCA Themes">
          {rcaThemes.length === 0
            ? <p className="text-xs text-foreground">No RCA data yet.</p>
            : (
            <ResponsiveContainer width="100%" height={200}>
              <PieChart>
                <Pie data={rcaThemes} dataKey="count" nameKey="category" cx="50%" cy="50%" outerRadius={70} label>
                  {rcaThemes.map((_: unknown, i: number) => (
                    <Cell key={i} fill={COLORS[i % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip contentStyle={TOOLTIP_STYLE} />
              </PieChart>
            </ResponsiveContainer>
          )}
        </Section>

        <Section title="Waste Heatmap">
          {wasteHeatmap.length === 0
            ? <p className="text-xs text-foreground">No waste data yet.</p>
            : (
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={wasteHeatmap} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--chart-grid))" />
                <XAxis type="number" tick={AXIS_TICK} stroke="hsl(var(--chart-axis))" />
                <YAxis dataKey="wasteType" type="category" tick={AXIS_TICK} stroke="hsl(var(--chart-axis))" width={90} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Bar dataKey="count" fill="#f59e0b" />
              </BarChart>
            </ResponsiveContainer>
          )}
        </Section>
      </div>

      {/* Row: Actions health + 5S trends */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Section title="Actions Health">
          <div className="flex gap-6 justify-center py-4">
            {[
              { label: 'Open',    val: actionsHealth['open'],    color: 'text-blue-700 dark:text-blue-400' },
              { label: 'Overdue', val: actionsHealth['overdue'], color: 'text-red-700 dark:text-red-400'  },
              { label: 'Closed',  val: actionsHealth['closed'],  color: 'text-green-700 dark:text-green-400'},
            ].map(({ label, val, color }) => (
              <div key={label} className="text-center">
                <p className={`text-3xl font-bold ${color}`}>{Number(val ?? 0)}</p>
                <p className="text-xs text-foreground mt-1">{label}</p>
              </div>
            ))}
          </div>
        </Section>

        <Section title="5S Score Trend">
          {sTrends.length === 0
            ? <p className="text-xs text-foreground">No 5S audit data yet.</p>
            : (
            <ResponsiveContainer width="100%" height={160}>
              <LineChart data={sTrends}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--chart-grid))" />
                <XAxis dataKey="month" tick={AXIS_TICK} stroke="hsl(var(--chart-axis))" />
                <YAxis domain={[0, 100]} tick={AXIS_TICK} stroke="hsl(var(--chart-axis))" />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Line type="monotone" dataKey="avg" stroke="#a78bfa" dot={false} name="Avg score" />
              </LineChart>
            </ResponsiveContainer>
          )}
        </Section>
      </div>

      {/* Ownership health */}
      <Section title="Ownership Health (top owners)">
        <div className="space-y-1">
          {ownerHealth.slice(0, 10).map((row: Record<string, unknown>) => (
            <div key={String(row.userId ?? "")} className="flex items-center justify-between text-sm py-1 border-b border-border/30 last:border-0">
              <span className="text-foreground truncate flex-1">
                {String(row.firstName ?? '')} {String(row.lastName ?? row.email ?? '')}
              </span>
              <span className="text-blue-700 dark:text-blue-400 ml-3 w-10 text-right">{String(row.open ?? 0)} open</span>
              <span className="text-red-700 dark:text-red-400  ml-3 w-14 text-right">{String(row.overdue ?? 0)} overdue</span>
            </div>
          ))}
        </div>
      </Section>
    </div>
  )
}
