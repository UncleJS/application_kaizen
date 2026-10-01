import { useAuth } from '@/lib/auth-context'

import { useState, useMemo } from 'react'
import { useQuery } from '@/hooks/use-api'
import { api, listAllItems, unwrapList, unwrapPagination } from '@/lib/api'
import { ListPager } from '@/components/shared/list-pager'
import { fmtDate, hasRole } from '@/lib/utils'
import { PageHeader } from '@/components/shared/page-header'
import { EmptyState } from '@/components/shared/empty-state'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Table, TableHeader, TableBody, TableRow, TableHead, TableCell,
} from '@/components/ui/table'
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  PlusCircle, Search, ArrowUpDown, ArrowUp, ArrowDown, MoreHorizontal,
} from 'lucide-react'
import { Link } from 'react-router-dom'

type SortKey = 'id' | 'itemId' | 'methodId' | 'statusId' | 'createdAt'
type SortDir = 'asc' | 'desc'

const COLUMNS: { key: SortKey; label: string }[] = [
  { key: 'id',        label: 'RCA'     },
  { key: 'itemId',    label: 'Item'    },
  { key: 'methodId',  label: 'Method'  },
  { key: 'statusId',  label: 'Status'  },
  { key: 'createdAt', label: 'Created' },
]

function SortIcon({ col, sortKey, dir }: { col: SortKey; sortKey: SortKey; dir: SortDir }) {
  if (col !== sortKey) return <ArrowUpDown className="ml-1 h-3.5 w-3.5 opacity-40" />
  return dir === 'asc'
    ? <ArrowUp   className="ml-1 h-3.5 w-3.5 text-primary" />
    : <ArrowDown className="ml-1 h-3.5 w-3.5 text-primary" />
}

// Custom icon for RCA
function SearchIcon({ className }: { className?: string }) {
  return <Search className={className} />
}

function buildLookupMap(arr: Record<string, unknown>[]): Record<number, string> {
  const m: Record<number, string> = {}
  for (const x of arr ?? []) m[Number(x.id)] = String(x.label ?? x.name ?? x.title ?? x.id)
  return m
}

export default function RcaPage() {
  const [search,  setSearch]  = useState('')
  const [page, setPage] = useState(1)
  const [sortKey, setSortKey] = useState<SortKey>('createdAt')
  const [sortDir, setSortDir] = useState<SortDir>('desc')

  const auth    = useAuth()
  const authUser = auth.status === 'authenticated' ? auth.user : null
  const canWrite  = authUser ? hasRole(authUser.roleCode, 'contributor') : false

  const { status, data }        = useQuery(() => api.rca.list({ page }), [page])
  const { data: itemsData }     = useQuery(() => listAllItems(), [])
  const { data: methodsData }   = useQuery(() => api.lookups.rcaMethods(), [])
  const { data: statusesData }  = useQuery(() => api.lookups.statuses('rca'), [])

  const rows: Record<string, unknown>[] = unwrapList(data)
  const { totalPages } = unwrapPagination(data)

  const itemMap   = useMemo(() => buildLookupMap(unwrapList(itemsData)), [itemsData])
  const methodMap = useMemo(() => buildLookupMap(unwrapList(methodsData)), [methodsData])
  const statusMap = useMemo(() => buildLookupMap(unwrapList(statusesData)), [statusesData])

  const sorted = useMemo(() => {
    const q = search.trim().toLowerCase()
    const filtered = rows.filter(r => {
      if (!q) return true
      const id = `rca #${String(r.id ?? '')}`.toLowerCase()
      const name = String(r.name ?? '').toLowerCase()
      const problem = String(r.problemStatement ?? '').toLowerCase()
      const itemTitle = String(itemMap[Number(r.itemId ?? 0)] ?? '').toLowerCase()
      return id.includes(q) || name.includes(q) || problem.includes(q) || itemTitle.includes(q)
    })

    return [...filtered].sort((a, b) => {
      let cmp = 0

      if (sortKey === 'id' || sortKey === 'itemId' || sortKey === 'methodId' || sortKey === 'statusId') {
        const av = Number(a[sortKey] ?? 0)
        const bv = Number(b[sortKey] ?? 0)
        cmp = av - bv
      } else if (sortKey === 'createdAt') {
        const av = new Date(String(a.createdAt ?? '')).getTime() || 0
        const bv = new Date(String(b.createdAt ?? '')).getTime() || 0
        cmp = av - bv
      }

      return sortDir === 'asc' ? cmp : -cmp
    })
  }, [rows, search, sortKey, sortDir, itemMap])

  function toggleSort(key: SortKey) {
    if (sortKey === key) setSortDir(d => d === 'asc' ? 'desc' : 'asc')
    else { setSortKey(key); setSortDir('asc') }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Root Cause Analysis"
        description="Document and track root cause investigations using structured methods."
        action={canWrite ? (
          <Button asChild size="sm">
            <Link to="/rca/new"><PlusCircle className="mr-2 h-4 w-4" />New RCA</Link>
          </Button>
        ) : undefined}
      />

      {/* Search */}
      <div className="relative max-w-sm">
        <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-foreground" />
        <Input
          className="pl-8"
          placeholder="Search RCAs…"
          value={search}
          onChange={e => setSearch(e.target.value)}
        />
      </div>

      {/* Table */}
      {status === 'error' && <p className="text-sm text-destructive">Failed to load.</p>}
      {status === 'loading' || status === 'idle' ? (
        <div className="py-20 text-center text-sm text-foreground">Loading…</div>
      ) : status === 'error' ? null : sorted.length === 0 ? (
        <EmptyState
          icon={SearchIcon}
          title="No RCAs yet"
          description="Start a root cause analysis to investigate the true source of a problem."
          action={canWrite ? <Button asChild size="sm"><Link to="/rca/new"><PlusCircle className="mr-2 h-4 w-4" />New RCA</Link></Button> : undefined}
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
                <TableRow key={String(row.id ?? "")} className="hover:bg-accent/30">
                  <TableCell className="font-medium max-w-xs truncate">
                    <Link to={`/rca/${row.id}`} className="hover:underline text-foreground">
                      {`RCA #${String(row.id ?? '')}`}
                    </Link>
                    <p className="text-xs text-muted-foreground truncate">{String(row.name ?? '—')}</p>
                  </TableCell>
                  <TableCell className="text-foreground text-sm max-w-[180px] truncate">
                    {itemMap[Number(row.itemId ?? 0)] ?? '—'}
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline" className="text-xs">{methodMap[Number(row.methodId ?? 0)] ?? '—'}</Badge>
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline" className="text-xs">{statusMap[Number(row.statusId ?? 0)] ?? '—'}</Badge>
                  </TableCell>
                  <TableCell className="text-foreground text-sm">{fmtDate(String(row.createdAt ?? ""))}</TableCell>
                  <TableCell>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon" className="h-7 w-7">
                          <MoreHorizontal className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem asChild>
                          <Link to={`/rca/${row.id}`}>View</Link>
                        </DropdownMenuItem>
                        {canWrite && (
                          <DropdownMenuItem asChild>
                            <Link to={`/rca/${row.id}/edit`}>Edit</Link>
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
      {status === 'success' && <ListPager page={page} totalPages={totalPages} onPage={setPage} />}
    </div>
  )
}
