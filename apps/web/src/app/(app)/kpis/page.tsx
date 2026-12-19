import { useAuth } from '@/lib/auth-context'

import { useState } from 'react'
import { useDebouncedValue, useQuery } from '@/hooks/use-api'
import { api, unwrapList, unwrapPagination } from '@/lib/api'
import { ListPager } from '@/components/shared/list-pager'
import { fmtDate, hasRole } from '@/lib/utils'
import { PageHeader } from '@/components/shared/page-header'
import { EmptyState } from '@/components/shared/empty-state'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Table, TableHeader, TableBody, TableRow, TableHead, TableCell,
} from '@/components/ui/table'
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip as ChartTooltip,
  ResponsiveContainer, ReferenceLine,
} from 'recharts'
import {
  PlusCircle, Search, TrendingUp, ArrowUpDown, ArrowUp, ArrowDown, MoreHorizontal, X,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { KpiEntryList } from './kpi-entry-list'

type SortKey = 'name' | 'unit' | 'direction' | 'target' | 'baseline' | 'updated'
type SortDir = 'asc' | 'desc'

const COLUMNS: { key: SortKey; label: string }[] = [
  { key: 'name',         label: 'KPI'         },
  { key: 'unit',         label: 'Unit'        },
  { key: 'direction',    label: 'Direction'   },
  { key: 'target',  label: 'Target'      },
  { key: 'baseline',label: 'Baseline'    },
  { key: 'updated',    label: 'Updated'     },
]

function SortIcon({ col, sortKey, dir }: { col: SortKey; sortKey: SortKey; dir: SortDir }) {
  if (col !== sortKey) return <ArrowUpDown className="ml-1 h-3.5 w-3.5 opacity-40" />
  return dir === 'asc'
    ? <ArrowUp   className="ml-1 h-3.5 w-3.5 text-primary" />
    : <ArrowDown className="ml-1 h-3.5 w-3.5 text-primary" />
}

export default function KpisPage() {
  const [search,   setSearch]   = useState('')
  const debouncedSearch = useDebouncedValue(search, 300)
  const [page, setPage] = useState(1)
  const [sortKey,  setSortKey]  = useState<SortKey>('name')
  const [sortDir,  setSortDir]  = useState<SortDir>('asc')
  const [selected, setSelected] = useState<number | null>(null)
  const [entriesPage, setEntriesPage] = useState(1)

  const auth    = useAuth()
  const authUser = auth.status === 'authenticated' ? auth.user : null
  const canWrite  = authUser ? hasRole(authUser.roleCode, 'contributor') : false
  const canArchive = authUser ? hasRole(authUser.roleCode, 'manager') : false

  const { status, data } = useQuery(
    () => api.kpis.list({ page, ...(debouncedSearch.trim() ? { search: debouncedSearch.trim() } : {}), sort: sortKey, order: sortDir }),
    [page, debouncedSearch, sortKey, sortDir],
  )
  const { data: entriesData, refetch: refetchEntries } = useQuery(
    () => selected ? api.kpis.listEntries(selected, { page: entriesPage }) : Promise.resolve(null),
    [selected, entriesPage],
  )

  const rows: Record<string, unknown>[] = unwrapList(data)
  const { totalPages } = unwrapPagination(data)
  const entries: Record<string, unknown>[] = unwrapList(entriesData)
  const { totalPages: entryPages } = unwrapPagination(entriesData)

  // Rows arrive already sorted by the server.
  const sorted = rows

  function toggleSort(key: SortKey) {
    if (sortKey === key) setSortDir(d => d === 'asc' ? 'desc' : 'asc')
    else { setSortKey(key); setSortDir('asc') }
    setPage(1)
  }

  const selectedKpi = rows.find(r => r.id === selected)

  // Build chart data from entries
  const chartData = entries
    .map((e: Record<string, unknown>) => ({ date: fmtDate(String(e.recordedAt ?? "")), value: Number(e.value) }))
    .reverse()

  return (
    <div className="space-y-6">
      <PageHeader
        title="KPI Dashboard"
        description="Track and trend key performance indicators for your improvement programme."
        action={canWrite ? (
          <Button asChild size="sm">
            <Link to="/kpis/new"><PlusCircle className="mr-2 h-4 w-4" />New KPI</Link>
          </Button>
        ) : undefined}
      />

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Left: KPI table */}
        <div className="xl:col-span-2 space-y-4">
          <div className="relative max-w-sm">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-foreground" />
            <Input
              className="pl-8"
              placeholder="Search KPIs…"
              value={search}
              onChange={e => { setSearch(e.target.value); setPage(1) }}
            />
          </div>

          {status === 'error' && <p className="text-sm text-destructive">Failed to load.</p>}
          {status === 'loading' || status === 'idle' ? (
            <div className="py-20 text-center text-sm text-foreground">Loading…</div>
          ) : status === 'error' ? null : sorted.length === 0 ? (
            <EmptyState
              icon={TrendingUp}
              title="No KPIs yet"
              description="Add your first KPI to start tracking performance trends."
              action={canWrite ? <Button asChild size="sm"><Link to="/kpis/new"><PlusCircle className="mr-2 h-4 w-4" />New KPI</Link></Button> : undefined}
            />
          ) : (
            <div className="rounded-md border border-border overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow>
                    {COLUMNS.map(col => (
                      <TableHead key={String(col.key ?? "")}>
                        <button
                          className="flex items-center text-xs font-semibold uppercase tracking-wide hover:text-foreground transition-colors"
                          onClick={() => toggleSort(col.key)}
                        >
                          {String(col.label ?? "")}
                          <SortIcon col={col.key} sortKey={sortKey} dir={sortDir} />
                        </button>
                      </TableHead>
                    ))}
                    <TableHead className="w-10" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {sorted.map((row: Record<string, unknown>) => (
                    <TableRow
                      key={String(row.id ?? "")}
                      className={`hover:bg-accent/30 cursor-pointer ${selected === row.id ? 'bg-primary/10 border-l-2 border-primary' : ''}`}
                      onClick={() => {
                        setEntriesPage(1)
                        setSelected(selected === row.id ? null : (row.id as number))
                      }}
                    >
                      <TableCell className="font-medium">{String(row.name ?? "")}</TableCell>
                      <TableCell className="text-foreground text-sm">{String(row.unit ?? '—')}</TableCell>
                      <TableCell>
                        <Badge variant="outline" className="text-xs capitalize">{String(row.direction ?? '—').replaceAll('_', ' ')}</Badge>
                      </TableCell>
                      <TableCell className="text-foreground text-sm">{String(row.targetValue ?? '—')}</TableCell>
                      <TableCell className="font-semibold">{String(row.baselineValue ?? '—')}</TableCell>
                      <TableCell className="text-foreground text-sm">{fmtDate(String(row.updatedAt ?? ""))}</TableCell>
                      <TableCell>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon" className="h-7 w-7" onClick={e => e.stopPropagation()}>
                              <MoreHorizontal className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            {canWrite && (
                              <DropdownMenuItem asChild>
                                <Link to={`/kpis/${row.id}/entry`}>Log Entry</Link>
                              </DropdownMenuItem>
                            )}
                            {canWrite && (
                              <DropdownMenuItem asChild>
                                <Link to={`/kpis/${row.id}/edit`}>Edit</Link>
                              </DropdownMenuItem>
                            )}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </div>

        {/* Right: chart panel */}
        <div>
          {selected && selectedKpi ? (
            <Card className="sticky top-6">
              <CardHeader className="pb-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <CardTitle className="text-base">{String(selectedKpi.name ?? "")}</CardTitle>
                    <p className="text-xs text-foreground mt-0.5">
                      {selectedKpi.unit ? `Unit: ${selectedKpi.unit}` : 'No unit'} ·{' '}
                      {selectedKpi.direction ? String(selectedKpi.direction).replaceAll('_', ' ') : 'no direction'}
                    </p>
                  </div>
                  <Button variant="ghost" size="icon" className="h-6 w-6 shrink-0" onClick={() => setSelected(null)}>
                    <X className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                {chartData.length === 0 ? (
                  <div className="h-40 flex items-center justify-center text-sm text-foreground">
                    No entries yet. Log the first value.
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height={200}>
                    <LineChart data={chartData} margin={{ top: 4, right: 8, bottom: 0, left: -16 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                      <XAxis dataKey="date" tick={{ fontSize: 10, fill: 'hsl(var(--muted-foreground))' }} />
                      <YAxis tick={{ fontSize: 10, fill: 'hsl(var(--muted-foreground))' }} />
                      <ChartTooltip
                        contentStyle={{ background: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: 6, fontSize: 12 }}
                        labelStyle={{ color: 'hsl(var(--foreground))' }}
                      />
                      {selectedKpi.targetValue != null && (
                        <ReferenceLine y={Number(selectedKpi.targetValue)} stroke="hsl(var(--primary))" strokeDasharray="4 2" label={{ value: 'Target', fill: 'hsl(var(--primary))', fontSize: 10 }} />
                      )}
                      <Line type="monotone" dataKey="value" stroke="hsl(var(--primary))" strokeWidth={2} dot={false} activeDot={{ r: 4 }} />
                    </LineChart>
                  </ResponsiveContainer>
                )}
                <KpiEntryList
                  kpiId={selected}
                  entries={entries}
                  canEdit={canWrite}
                  canArchive={canArchive}
                  onChanged={() => { void refetchEntries() }}
                />
                <ListPager page={entriesPage} totalPages={entryPages} onPage={setEntriesPage} />
                {canWrite && (
                  <div className="mt-3 text-center">
                    <Button asChild size="sm" variant="outline" className="w-full">
                      <Link to={`/kpis/${selected}/entry`}>
                        <PlusCircle className="mr-2 h-3.5 w-3.5" />Log Entry
                      </Link>
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>
          ) : (
            <div className="h-48 flex items-center justify-center rounded-lg border border-dashed border-border text-sm text-foreground text-center px-6">
              Click a KPI row to see its trend chart
            </div>
          )}
        </div>
      </div>
      <ListPager page={page} totalPages={totalPages} onPage={setPage} />
    </div>
  )
}
