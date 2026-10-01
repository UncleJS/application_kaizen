import { useAuth } from '@/lib/auth-context'

import { useState, useMemo } from 'react'
import { useQuery } from '@/hooks/use-api'
import { api, listAllTemplates, unwrapList, unwrapPagination } from '@/lib/api'
import { ListPager } from '@/components/shared/list-pager'
import { fmtDate, hasRole } from '@/lib/utils'
import { PageHeader } from '@/components/shared/page-header'
import { EmptyState } from '@/components/shared/empty-state'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs'
import {
  Table, TableHeader, TableBody, TableRow, TableHead, TableCell,
} from '@/components/ui/table'
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  PlusCircle, Search, CheckCircle2, ArrowUpDown, ArrowUp, ArrowDown, MoreHorizontal,
} from 'lucide-react'
import { Link } from 'react-router-dom'

// ─── Templates ────────────────────────────────────────────────────────────────

type TplSortKey = 'name' | 'description' | 'areaId' | 'isActive' | 'updatedAt'
type RunSortKey = 'templateId' | 'statusId' | 'scorePct' | 'assignedTo' | 'conductedAt'
type SortDir = 'asc' | 'desc'

function SortIcon<T extends string>({ col, sortKey, dir }: { col: T; sortKey: T; dir: SortDir }) {
  if (col !== sortKey) return <ArrowUpDown className="ml-1 h-3.5 w-3.5 opacity-40" />
  return dir === 'asc'
    ? <ArrowUp   className="ml-1 h-3.5 w-3.5 text-primary" />
    : <ArrowDown className="ml-1 h-3.5 w-3.5 text-primary" />
}

function buildLookupMap(arr: Record<string, unknown>[]): Record<number, string> {
  const m: Record<number, string> = {}
  for (const x of arr ?? []) {
    const id = Number(x.id ?? 0)
    if (!id) continue
    m[id] = String(x.label ?? x.name ?? x.title ?? x.code ?? `#${id}`)
  }
  return m
}

function buildUserMap(arr: Record<string, unknown>[]): Record<number, string> {
  const m: Record<number, string> = {}
  for (const x of arr ?? []) {
    const id = Number(x.id ?? 0)
    if (!id) continue
    m[id] = `${String(x.firstName ?? '')} ${String(x.lastName ?? '')}`.trim() || String(x.email ?? `#${id}`)
  }
  return m
}

function scorePct(row: Record<string, unknown>): number | null {
  const total = Number(row.totalScore ?? NaN)
  const max = Number(row.maxScore ?? NaN)
  if (!Number.isFinite(total) || !Number.isFinite(max) || max <= 0) return null
  return Math.round((total / max) * 100)
}

function TemplatesTab() {
  const [search,  setSearch]  = useState('')
  const [page, setPage] = useState(1)
  const [sortKey, setSortKey] = useState<TplSortKey>('name')
  const [sortDir, setSortDir] = useState<SortDir>('asc')

  const auth    = useAuth()
  const authUser = auth.status === 'authenticated' ? auth.user : null
  const canWrite  = authUser ? hasRole(authUser.roleCode, 'contributor') : false

  const { status, data } = useQuery(() => api.audit.templates.list({ page }), [page])
  const { data: areaData } = useQuery(() => api.lookups.areas(), [])

  const rows: Record<string, unknown>[] = unwrapList(data)
  const { totalPages } = unwrapPagination(data)
  const areaMap = useMemo(() => buildLookupMap(unwrapList(areaData)), [areaData])

  const sorted = useMemo(() => {
    const q = search.trim().toLowerCase()
    const filtered = rows.filter((r) => {
      if (!q) return true
      const haystack = `${String(r.name ?? '')} ${String(r.description ?? '')} ${String(areaMap[Number(r.areaId ?? 0)] ?? '')}`.toLowerCase()
      return haystack.includes(q)
    })

    return [...filtered].sort((a, b) => {
      let cmp = 0
      if (sortKey === 'updatedAt') {
        cmp = (new Date(String(a.updatedAt ?? '')).getTime() || 0) - (new Date(String(b.updatedAt ?? '')).getTime() || 0)
      } else if (sortKey === 'isActive') {
        cmp = Number(Boolean(a.isActive)) - Number(Boolean(b.isActive))
      } else {
        const av =
          sortKey === 'name' ? String(a.name ?? '') :
          sortKey === 'description' ? String(a.description ?? '') :
          String(areaMap[Number(a.areaId ?? 0)] ?? '')
        const bv =
          sortKey === 'name' ? String(b.name ?? '') :
          sortKey === 'description' ? String(b.description ?? '') :
          String(areaMap[Number(b.areaId ?? 0)] ?? '')
        cmp = av.localeCompare(bv)
      }
      return sortDir === 'asc' ? cmp : -cmp
    })
  }, [rows, search, sortKey, sortDir, areaMap])

  function toggleSort(key: TplSortKey) {
    if (sortKey === key) setSortDir(d => d === 'asc' ? 'desc' : 'asc')
    else { setSortKey(key); setSortDir('asc') }
  }

  const COLS: { key: TplSortKey; label: string }[] = [
    { key: 'name',       label: 'Template'  },
    { key: 'description',label: 'Description' },
    { key: 'areaId',     label: 'Area'      },
    { key: 'isActive',   label: 'Active'    },
    { key: 'updatedAt',  label: 'Updated'   },
  ]

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-4">
        <div className="relative max-w-sm flex-1">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-foreground" />
          <Input className="pl-8" placeholder="Search templates…" value={search} onChange={e => setSearch(e.target.value)} />
        </div>
        {canWrite && (
          <Button asChild size="sm">
            <Link to="/audit/templates/new"><PlusCircle className="mr-2 h-4 w-4" />New Template</Link>
          </Button>
        )}
      </div>

      {status === 'error' && <p className="text-sm text-destructive">Failed to load.</p>}
      {status === 'loading' || status === 'idle' ? (
        <div className="py-20 text-center text-sm text-foreground">Loading…</div>
      ) : status === 'error' ? null : sorted.length === 0 ? (
        <EmptyState
          icon={CheckCircle2}
          title="No templates yet"
          description="Create a 5S audit template to define the checklist items for each pillar."
          action={canWrite ? <Button asChild size="sm"><Link to="/audit/templates/new"><PlusCircle className="mr-2 h-4 w-4" />New Template</Link></Button> : undefined}
        />
      ) : (
        <div className="rounded-md border border-border overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                {COLS.map(col => (
                  <TableHead key={String(col.key ?? "")}>
                    <button className="flex items-center text-xs font-semibold uppercase tracking-wide hover:text-foreground transition-colors" onClick={() => toggleSort(col.key)}>
                      {String(col.label ?? "")}<SortIcon col={col.key} sortKey={sortKey} dir={sortDir} />
                    </button>
                  </TableHead>
                ))}
                <TableHead className="w-10" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {sorted.map((row: Record<string, unknown>) => (
                <TableRow key={String(row.id ?? "")} className="hover:bg-accent/30">
                  <TableCell className="font-medium">
                    <Link to={`/audit/templates/${row.id}`} className="hover:underline text-foreground">{String(row.name ?? "")}</Link>
                  </TableCell>
                  <TableCell className="text-foreground text-sm max-w-[360px] truncate">{String(row.description ?? '—')}</TableCell>
                  <TableCell><Badge variant="outline" className="text-xs">{areaMap[Number(row.areaId ?? 0)] ?? '—'}</Badge></TableCell>
                  <TableCell className="text-foreground text-sm">{row.isActive ? 'Yes' : 'No'}</TableCell>
                  <TableCell className="text-foreground text-sm">{fmtDate(String(row.updatedAt ?? ""))}</TableCell>
                  <TableCell>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon" className="h-7 w-7"><MoreHorizontal className="h-4 w-4" /></Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem asChild><Link to={`/audit/templates/${row.id}`}>View</Link></DropdownMenuItem>
                        {canWrite && (
                          <DropdownMenuItem asChild><Link to={`/audit/templates/${row.id}/edit`}>Edit</Link></DropdownMenuItem>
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
      {status === 'success' && <ListPager page={page} totalPages={totalPages} onPage={setPage} />}
    </div>
  )
}

// ─── Runs ─────────────────────────────────────────────────────────────────────

function RunsTab() {
  const [search,  setSearch]  = useState('')
  const [page, setPage] = useState(1)
  const [sortKey, setSortKey] = useState<RunSortKey>('conductedAt')
  const [sortDir, setSortDir] = useState<SortDir>('desc')

  const auth    = useAuth()
  const authUser = auth.status === 'authenticated' ? auth.user : null
  const canWrite  = authUser ? hasRole(authUser.roleCode, 'contributor') : false

  const { status, data } = useQuery(() => api.audit.runs.list({ page }), [page])
  const { data: templatesData } = useQuery(() => listAllTemplates(), [])
  const { data: statusData } = useQuery(() => api.lookups.statuses('audit_run'), [])
  const { data: usersData } = useQuery(() => api.lookups.users(), [])

  const rows: Record<string, unknown>[] = unwrapList(data)
  const { totalPages } = unwrapPagination(data)
  const templateMap = useMemo(() => {
    const m: Record<number, string> = {}
    for (const t of unwrapList(templatesData)) {
      const id = Number(t.id ?? 0)
      if (!id) continue
      m[id] = String(t.name ?? `#${id}`)
    }
    return m
  }, [templatesData])
  const statusMap = useMemo(() => buildLookupMap(unwrapList(statusData)), [statusData])
  const userMap = useMemo(() => buildUserMap(unwrapList(usersData)), [usersData])

  const sorted = useMemo(() => {
    const q = search.trim().toLowerCase()
    const filtered = rows.filter((r) => {
      if (!q) return true
      const haystack = [
        templateMap[Number(r.templateId ?? 0)] ?? '',
        statusMap[Number(r.statusId ?? 0)] ?? '',
        userMap[Number(r.assignedTo ?? 0)] ?? '',
      ].join(' ').toLowerCase()
      return haystack.includes(q)
    })

    return [...filtered].sort((a, b) => {
      let cmp = 0
      if (sortKey === 'conductedAt') {
        const av = new Date(String(a.conductedAt ?? a.scheduledAt ?? '')).getTime() || 0
        const bv = new Date(String(b.conductedAt ?? b.scheduledAt ?? '')).getTime() || 0
        cmp = av - bv
      } else if (sortKey === 'scorePct') {
        cmp = (scorePct(a) ?? -1) - (scorePct(b) ?? -1)
      } else {
        const av =
          sortKey === 'templateId' ? String(templateMap[Number(a.templateId ?? 0)] ?? '') :
          sortKey === 'statusId' ? String(statusMap[Number(a.statusId ?? 0)] ?? '') :
          String(userMap[Number(a.assignedTo ?? 0)] ?? '')
        const bv =
          sortKey === 'templateId' ? String(templateMap[Number(b.templateId ?? 0)] ?? '') :
          sortKey === 'statusId' ? String(statusMap[Number(b.statusId ?? 0)] ?? '') :
          String(userMap[Number(b.assignedTo ?? 0)] ?? '')
        cmp = av.localeCompare(bv)
      }
      return sortDir === 'asc' ? cmp : -cmp
    })
  }, [rows, search, sortKey, sortDir, templateMap, statusMap, userMap])

  function toggleSort(key: RunSortKey) {
    if (sortKey === key) setSortDir(d => d === 'asc' ? 'desc' : 'asc')
    else { setSortKey(key); setSortDir('asc') }
  }

  const COLS: { key: RunSortKey; label: string }[] = [
    { key: 'templateId',        label: 'Template'    },
    { key: 'statusId',          label: 'Status'      },
    { key: 'scorePct',          label: 'Score'       },
    { key: 'assignedTo',        label: 'Conducted by'},
    { key: 'conductedAt',       label: 'Date'        },
  ]

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-4">
        <div className="relative max-w-sm flex-1">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-foreground" />
          <Input className="pl-8" placeholder="Search audit runs…" value={search} onChange={e => setSearch(e.target.value)} />
        </div>
        {canWrite && (
          <Button asChild size="sm">
            <Link to="/audit/runs/new"><PlusCircle className="mr-2 h-4 w-4" />New Audit Run</Link>
          </Button>
        )}
      </div>

      {status === 'error' && <p className="text-sm text-destructive">Failed to load.</p>}
      {status === 'loading' || status === 'idle' ? (
        <div className="py-20 text-center text-sm text-foreground">Loading…</div>
      ) : status === 'error' ? null : sorted.length === 0 ? (
        <EmptyState
          icon={CheckCircle2}
          title="No audit runs yet"
          description="Start a 5S audit run using one of your templates."
          action={canWrite ? <Button asChild size="sm"><Link to="/audit/runs/new"><PlusCircle className="mr-2 h-4 w-4" />New Audit Run</Link></Button> : undefined}
        />
      ) : (
        <div className="rounded-md border border-border overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                {COLS.map(col => (
                  <TableHead key={String(col.key ?? "")}>
                    <button className="flex items-center text-xs font-semibold uppercase tracking-wide hover:text-foreground transition-colors" onClick={() => toggleSort(col.key)}>
                      {String(col.label ?? "")}<SortIcon col={col.key} sortKey={sortKey} dir={sortDir} />
                    </button>
                  </TableHead>
                ))}
                <TableHead className="w-10" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {sorted.map((row: Record<string, unknown>) => (
                <TableRow key={String(row.id ?? "")} className="hover:bg-accent/30">
                  <TableCell className="font-medium">
                    <Link to={`/audit/runs/${row.id}`} className="hover:underline text-foreground">{templateMap[Number(row.templateId ?? 0)] ?? '—'}</Link>
                  </TableCell>
                  <TableCell><Badge variant="outline" className="text-xs">{statusMap[Number(row.statusId ?? 0)] ?? '—'}</Badge></TableCell>
                  <TableCell className="font-semibold">{scorePct(row) != null ? `${scorePct(row)}%` : '—'}</TableCell>
                  <TableCell className="text-foreground text-sm">{userMap[Number(row.assignedTo ?? 0)] ?? '—'}</TableCell>
                  <TableCell className="text-foreground text-sm">{fmtDate(String(row.conductedAt ?? row.scheduledAt ?? ""))}</TableCell>
                  <TableCell>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon" className="h-7 w-7"><MoreHorizontal className="h-4 w-4" /></Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem asChild><Link to={`/audit/runs/${row.id}`}>View</Link></DropdownMenuItem>
                        {canWrite && (
                          <DropdownMenuItem asChild><Link to={`/audit/runs/${row.id}/score`}>Score Run</Link></DropdownMenuItem>
                        )}
                        {canWrite && (
                          <DropdownMenuItem asChild><Link to={`/audit/runs/${row.id}/edit`}>Edit</Link></DropdownMenuItem>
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
      {status === 'success' && <ListPager page={page} totalPages={totalPages} onPage={setPage} />}
    </div>
  )
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function AuditPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="5S Audits"
        description="Manage audit templates and conduct 5S audit runs across areas."
      />
      <Tabs defaultValue="runs">
        <TabsList>
          <TabsTrigger value="runs">Audit Runs</TabsTrigger>
          <TabsTrigger value="templates">Templates</TabsTrigger>
        </TabsList>
        <TabsContent value="runs" className="mt-4">
          <RunsTab />
        </TabsContent>
        <TabsContent value="templates" className="mt-4">
          <TemplatesTab />
        </TabsContent>
      </Tabs>
    </div>
  )
}
