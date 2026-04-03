'use client'

import { useAuth } from '@/lib/auth-context'

import { useState, useMemo } from 'react'
import Link from 'next/link'
import { useQuery } from '@/hooks/use-api'
import { api, unwrapList } from '@/lib/api'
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

// ─── Templates ────────────────────────────────────────────────────────────────

type TplSortKey = 'name' | 'pillarCode' | 'itemCount' | 'updatedAt'
type RunSortKey = 'templateName' | 'statusCode' | 'score' | 'conductedAt' | 'conductedByEmail'
type SortDir = 'asc' | 'desc'

function SortIcon<T extends string>({ col, sortKey, dir }: { col: T; sortKey: T; dir: SortDir }) {
  if (col !== sortKey) return <ArrowUpDown className="ml-1 h-3.5 w-3.5 opacity-40" />
  return dir === 'asc'
    ? <ArrowUp   className="ml-1 h-3.5 w-3.5 text-primary" />
    : <ArrowDown className="ml-1 h-3.5 w-3.5 text-primary" />
}

function TemplatesTab() {
  const [search,  setSearch]  = useState('')
  const [sortKey, setSortKey] = useState<TplSortKey>('name')
  const [sortDir, setSortDir] = useState<SortDir>('asc')

  const auth    = useAuth()
  const authUser = auth.status === 'authenticated' ? auth.user : null
  const canWrite  = authUser ? hasRole(authUser.roleCode, 'contributor') : false

  const { status, data } = useQuery(() => api.audit.templates.list(), [])
  const rows: Record<string, unknown>[] = unwrapList(data)

  const sorted = useMemo(() => {
    const filtered = rows.filter(r => !search || String(r.name ?? '').toLowerCase().includes(search.toLowerCase()))
    return [...filtered].sort((a, b) => {
      const cmp = String(a[sortKey] ?? '').localeCompare(String(b[sortKey] ?? ''))
      return sortDir === 'asc' ? cmp : -cmp
    })
  }, [rows, search, sortKey, sortDir])

  function toggleSort(key: TplSortKey) {
    if (sortKey === key) setSortDir(d => d === 'asc' ? 'desc' : 'asc')
    else { setSortKey(key); setSortDir('asc') }
  }

  const COLS: { key: TplSortKey; label: string }[] = [
    { key: 'name',       label: 'Template'  },
    { key: 'pillarCode', label: 'Pillar'    },
    { key: 'itemCount',  label: 'Items'     },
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
            <Link href="/audit/templates/new"><PlusCircle className="mr-2 h-4 w-4" />New Template</Link>
          </Button>
        )}
      </div>

      {status === 'loading' || status === 'idle' ? (
        <div className="py-20 text-center text-sm text-foreground">Loading…</div>
      ) : sorted.length === 0 ? (
        <EmptyState
          icon={CheckCircle2}
          title="No templates yet"
          description="Create a 5S audit template to define the checklist items for each pillar."
          action={canWrite ? <Button asChild size="sm"><Link href="/audit/templates/new"><PlusCircle className="mr-2 h-4 w-4" />New Template</Link></Button> : undefined}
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
                    <Link href={`/audit/templates/${row.id}`} className="hover:underline text-foreground">{String(row.name ?? "")}</Link>
                  </TableCell>
                  <TableCell><Badge variant="outline" className="text-xs">{String(row.pillarCode ?? '—')}</Badge></TableCell>
                  <TableCell className="text-foreground text-sm">{String(row.itemCount ?? '—')}</TableCell>
                  <TableCell className="text-foreground text-sm">{fmtDate(String(row.updatedAt ?? ""))}</TableCell>
                  <TableCell>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon" className="h-7 w-7"><MoreHorizontal className="h-4 w-4" /></Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem asChild><Link href={`/audit/templates/${row.id}`}>View</Link></DropdownMenuItem>
                        {canWrite && (
                          <DropdownMenuItem asChild><Link href={`/audit/templates/${row.id}/edit`}>Edit</Link></DropdownMenuItem>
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
  )
}

// ─── Runs ─────────────────────────────────────────────────────────────────────

function RunsTab() {
  const [search,  setSearch]  = useState('')
  const [sortKey, setSortKey] = useState<RunSortKey>('conductedAt')
  const [sortDir, setSortDir] = useState<SortDir>('desc')

  const auth    = useAuth()
  const authUser = auth.status === 'authenticated' ? auth.user : null
  const canWrite  = authUser ? hasRole(authUser.roleCode, 'contributor') : false

  const { status, data } = useQuery(() => api.audit.runs.list(), [])
  const rows: Record<string, unknown>[] = unwrapList(data)

  const sorted = useMemo(() => {
    const filtered = rows.filter(r => !search || String(r.templateName ?? '').toLowerCase().includes(search.toLowerCase()))
    return [...filtered].sort((a, b) => {
      const cmp = String(a[sortKey] ?? '').localeCompare(String(b[sortKey] ?? ''))
      return sortDir === 'asc' ? cmp : -cmp
    })
  }, [rows, search, sortKey, sortDir])

  function toggleSort(key: RunSortKey) {
    if (sortKey === key) setSortDir(d => d === 'asc' ? 'desc' : 'asc')
    else { setSortKey(key); setSortDir('asc') }
  }

  const COLS: { key: RunSortKey; label: string }[] = [
    { key: 'templateName',      label: 'Template'    },
    { key: 'statusCode',        label: 'Status'      },
    { key: 'score',             label: 'Score'       },
    { key: 'conductedByEmail',  label: 'Conducted by'},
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
            <Link href="/audit/runs/new"><PlusCircle className="mr-2 h-4 w-4" />New Audit Run</Link>
          </Button>
        )}
      </div>

      {status === 'loading' || status === 'idle' ? (
        <div className="py-20 text-center text-sm text-foreground">Loading…</div>
      ) : sorted.length === 0 ? (
        <EmptyState
          icon={CheckCircle2}
          title="No audit runs yet"
          description="Start a 5S audit run using one of your templates."
          action={canWrite ? <Button asChild size="sm"><Link href="/audit/runs/new"><PlusCircle className="mr-2 h-4 w-4" />New Audit Run</Link></Button> : undefined}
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
                    <Link href={`/audit/runs/${row.id}`} className="hover:underline text-foreground">{String(row.templateName ?? '—')}</Link>
                  </TableCell>
                  <TableCell><Badge variant="outline" className="text-xs">{String(row.statusCode ?? '—')}</Badge></TableCell>
                  <TableCell className="font-semibold">{row.score != null ? `${row.score}%` : '—'}</TableCell>
                  <TableCell className="text-foreground text-sm">{String(row.conductedByEmail ?? '—')}</TableCell>
                  <TableCell className="text-foreground text-sm">{fmtDate(String(row.conductedAt ?? ""))}</TableCell>
                  <TableCell>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon" className="h-7 w-7"><MoreHorizontal className="h-4 w-4" /></Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem asChild><Link href={`/audit/runs/${row.id}`}>View</Link></DropdownMenuItem>
                        {canWrite && (
                          <DropdownMenuItem asChild><Link href={`/audit/runs/${row.id}/edit`}>Edit</Link></DropdownMenuItem>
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
