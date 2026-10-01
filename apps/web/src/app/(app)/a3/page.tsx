import { useAuth } from '@/lib/auth-context'

import { useState, useMemo } from 'react'
import { useQuery } from '@/hooks/use-api'
import { api, unwrapList, unwrapPagination } from '@/lib/api'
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
  PlusCircle, Search, FileText, ArrowUpDown, ArrowUp, ArrowDown, MoreHorizontal,
} from 'lucide-react'
import { Link } from 'react-router-dom'

type SortKey = 'title' | 'statusId' | 'assignedTo' | 'goal' | 'updatedAt'
type SortDir = 'asc' | 'desc'

const COLUMNS: { key: SortKey; label: string }[] = [
  { key: 'title',       label: 'A3 Title'   },
  { key: 'statusId',    label: 'Status'     },
  { key: 'assignedTo',  label: 'Owner'      },
  { key: 'goal',        label: 'Target'     },
  { key: 'updatedAt',   label: 'Updated'    },
]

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

function SortIcon({ col, sortKey, dir }: { col: SortKey; sortKey: SortKey; dir: SortDir }) {
  if (col !== sortKey) return <ArrowUpDown className="ml-1 h-3.5 w-3.5 opacity-40" />
  return dir === 'asc'
    ? <ArrowUp   className="ml-1 h-3.5 w-3.5 text-primary" />
    : <ArrowDown className="ml-1 h-3.5 w-3.5 text-primary" />
}

export default function A3Page() {
  const [search,  setSearch]  = useState('')
  const [page, setPage] = useState(1)
  const [sortKey, setSortKey] = useState<SortKey>('updatedAt')
  const [sortDir, setSortDir] = useState<SortDir>('desc')

  const auth    = useAuth()
  const authUser = auth.status === 'authenticated' ? auth.user : null
  const canWrite  = authUser ? hasRole(authUser.roleCode, 'contributor') : false

  const { status, data }         = useQuery(() => api.a3.list({ page }), [page])
  const { data: statusesData }   = useQuery(() => api.lookups.statuses('a3'), [])
  const { data: usersData }      = useQuery(() => api.lookups.users(), [])

  const rows: Record<string, unknown>[] = unwrapList(data)
  const { totalPages } = unwrapPagination(data)

  const statusMap = useMemo(() => buildLookupMap(unwrapList(statusesData)), [statusesData])
  const userMap   = useMemo(() => buildUserMap(unwrapList(usersData)), [usersData])

  const sorted = useMemo(() => {
    const q = search.trim().toLowerCase()
    const filtered = rows.filter(r => {
      if (!q) return true
      const haystack = [
        String(r.title ?? ''),
        String(r.goal ?? ''),
        String(statusMap[Number(r.statusId ?? 0)] ?? ''),
        String(userMap[Number(r.assignedTo ?? 0)] ?? ''),
      ].join(' ').toLowerCase()
      return haystack.includes(q)
    })

    return [...filtered].sort((a, b) => {
      let cmp = 0
      if (sortKey === 'updatedAt') {
        const av = new Date(String(a.updatedAt ?? '')).getTime() || 0
        const bv = new Date(String(b.updatedAt ?? '')).getTime() || 0
        cmp = av - bv
      } else {
        const av =
          sortKey === 'title' ? String(a.title ?? '') :
          sortKey === 'goal' ? String(a.goal ?? '') :
          sortKey === 'statusId' ? String(statusMap[Number(a.statusId ?? 0)] ?? '') :
          String(userMap[Number(a.assignedTo ?? 0)] ?? '')
        const bv =
          sortKey === 'title' ? String(b.title ?? '') :
          sortKey === 'goal' ? String(b.goal ?? '') :
          sortKey === 'statusId' ? String(statusMap[Number(b.statusId ?? 0)] ?? '') :
          String(userMap[Number(b.assignedTo ?? 0)] ?? '')
        cmp = av.localeCompare(bv)
      }
      return sortDir === 'asc' ? cmp : -cmp
    })
  }, [rows, search, sortKey, sortDir, statusMap, userMap])

  function toggleSort(key: SortKey) {
    if (sortKey === key) setSortDir(d => d === 'asc' ? 'desc' : 'asc')
    else { setSortKey(key); setSortDir('asc') }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="A3 Reports"
        description="Structured A3 problem-solving reports linked to items and Kaizen events."
        action={canWrite ? (
          <Button asChild size="sm">
            <Link to="/a3/new"><PlusCircle className="mr-2 h-4 w-4" />New A3</Link>
          </Button>
        ) : undefined}
      />

      {/* Search */}
      <div className="relative max-w-sm">
        <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-foreground" />
        <Input
          className="pl-8"
          placeholder="Search A3s…"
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
          icon={FileText}
          title="No A3 reports"
          description="Create your first A3 report to document a problem and its structured solution."
          action={canWrite ? <Button asChild size="sm"><Link to="/a3/new"><PlusCircle className="mr-2 h-4 w-4" />New A3</Link></Button> : undefined}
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
                  <TableCell className="font-medium max-w-[200px] truncate">
                    <Link to={`/a3/${row.id}`} className="hover:underline text-foreground">
                      {String(row.title ?? "")}
                    </Link>
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline" className="text-xs">{statusMap[Number(row.statusId ?? 0)] ?? '—'}</Badge>
                  </TableCell>
                  <TableCell className="text-foreground text-sm">{userMap[Number(row.assignedTo ?? 0)] ?? '—'}</TableCell>
                  <TableCell className="text-foreground text-sm max-w-[280px] truncate">{String(row.goal ?? '—')}</TableCell>
                  <TableCell className="text-foreground text-sm">{fmtDate(String(row.updatedAt ?? ""))}</TableCell>
                  <TableCell>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon" className="h-7 w-7">
                          <MoreHorizontal className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem asChild>
                          <Link to={`/a3/${row.id}`}>View</Link>
                        </DropdownMenuItem>
                        {canWrite && (
                          <DropdownMenuItem asChild>
                            <Link to={`/a3/${row.id}/edit`}>Edit</Link>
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
