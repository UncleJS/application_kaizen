import { useAuth } from '@/lib/auth-context'

import { useState } from 'react'
import { useDebouncedValue, useQuery } from '@/hooks/use-api'
import { api, listAllItems, unwrapList, unwrapPagination } from '@/lib/api'
import { ListPager } from '@/components/shared/list-pager'
import { fmtDate, isOverdue, hasRole } from '@/lib/utils'
import { PageHeader } from '@/components/shared/page-header'
import { EmptyState } from '@/components/shared/empty-state'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Table, TableHeader, TableBody, TableRow, TableHead, TableCell,
} from '@/components/ui/table'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { ACTION_DONE_STATUSES } from '@kaizen/shared'
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  PlusCircle, Search, CheckSquare, ArrowUpDown, ArrowUp, ArrowDown, MoreHorizontal,
} from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'

// Sorting runs on the server across every page (GET /actions?sort=&order=).
type SortKey = 'title' | 'status' | 'priority' | 'dueDate' | 'assigned'
type SortDir = 'asc' | 'desc'

const COLUMNS: { key: SortKey; label: string }[] = [
  { key: 'title',     label: 'Title'    },
  { key: 'status',    label: 'Status'   },
  { key: 'priority',  label: 'Priority' },
  { key: 'dueDate',   label: 'Due'      },
  { key: 'assigned',  label: 'Assigned' },
]

const ALL_ITEMS = 'all'

function SortIcon({ col, sortKey, dir }: { col: SortKey; sortKey: SortKey; dir: SortDir }) {
  if (col !== sortKey) return <ArrowUpDown className="ml-1 h-3.5 w-3.5 opacity-40" />
  return dir === 'asc'
    ? <ArrowUp   className="ml-1 h-3.5 w-3.5 text-primary" />
    : <ArrowDown className="ml-1 h-3.5 w-3.5 text-primary" />
}

export default function ActionsPage() {
  const [searchParams] = useSearchParams()
  const [search,  setSearch]  = useState('')
  const debouncedSearch = useDebouncedValue(search, 300)
  const [page, setPage] = useState(1)
  const [overdue, setOverdue] = useState(() => {
    const flag = searchParams.get('overdue')
    return flag === '1' || flag === 'true'
  })
  const [itemFilter, setItemFilter] = useState(() => {
    const fromUrl = Number(searchParams.get('itemId'))
    return Number.isInteger(fromUrl) && fromUrl > 0 ? String(fromUrl) : ALL_ITEMS
  })
  const [sortKey, setSortKey] = useState<SortKey>('dueDate')
  const [sortDir, setSortDir] = useState<SortDir>('asc')

  const auth    = useAuth()
  const authUser = auth.status === 'authenticated' ? auth.user : null
  const canWrite  = authUser ? hasRole(authUser.roleCode, 'contributor') : false

  const { status, data } = useQuery(
    () => api.actions.list({
      page,
      ...(overdue ? { overdue: 'true' } : {}),
      ...(debouncedSearch.trim() ? { search: debouncedSearch.trim() } : {}),
      ...(itemFilter !== ALL_ITEMS ? { itemId: Number(itemFilter) } : {}),
      sort:  sortKey,
      order: sortDir,
    }),
    [overdue, page, debouncedSearch, itemFilter, sortKey, sortDir],
  )
  const { data: itemsData } = useQuery(() => listAllItems(), [])
  const itemOptions: Record<string, unknown>[] = unwrapList(itemsData)
  const rows: Record<string, unknown>[] = unwrapList(data)
  const { totalPages } = unwrapPagination(data)

  // Rows arrive already sorted by the server.
  const sorted = rows

  function toggleSort(key: SortKey) {
    if (sortKey === key) setSortDir(d => d === 'asc' ? 'desc' : 'asc')
    else { setSortKey(key); setSortDir('asc') }
    setPage(1)
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Actions"
        description="Track corrective and improvement actions across all items."
        action={canWrite ? (
          <Button asChild size="sm">
            <Link to="/actions/new"><PlusCircle className="mr-2 h-4 w-4" />New Action</Link>
          </Button>
        ) : undefined}
      />

      <div className="flex items-center gap-4">
        <div className="relative max-w-sm flex-1">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-foreground" />
          <Input
            className="pl-8"
            placeholder="Search actions…"
            value={search}
            onChange={e => { setSearch(e.target.value); setPage(1) }}
          />
        </div>
        <div className="w-72">
          <Select value={itemFilter} onValueChange={(v) => { setItemFilter(v); setPage(1) }}>
            <SelectTrigger aria-label="Filter by item"><SelectValue placeholder="All items" /></SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL_ITEMS}>All items</SelectItem>
              {itemOptions.map((it) => (
                <SelectItem key={String(it.id ?? '')} value={String(it.id)}>
                  {[it.refNumber, it.title].filter(Boolean).map(String).join(' ')}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={overdue}
            onChange={(e) => { setOverdue(e.target.checked); setPage(1) }}
          />
          Overdue
        </label>
      </div>

      {/* Table */}
      {status === 'error' && <p className="text-sm text-destructive">Failed to load.</p>}
      {status === 'loading' || status === 'idle' ? (
        <div className="py-20 text-center text-sm text-foreground">Loading…</div>
      ) : status === 'error' ? null : sorted.length === 0 ? (
        <EmptyState
          icon={CheckSquare}
          title="No actions yet"
          description="Create your first action to start tracking corrective and improvement work."
          action={canWrite ? <Button asChild size="sm"><Link to="/actions/new"><PlusCircle className="mr-2 h-4 w-4" />New Action</Link></Button> : undefined}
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
              {sorted.map((row: Record<string, unknown>) => {
                const done = ACTION_DONE_STATUSES.includes(String(row.statusCode ?? ''))
                const late = !done && isOverdue(row.dueDate as string)
                return (
                <TableRow key={String(row.id ?? "")} className="hover:bg-accent/30">
                  <TableCell className="font-medium max-w-xs truncate">
                    <Link to={`/actions/${row.id}`} className="hover:underline text-foreground">
                      {String(row.title ?? "")}
                    </Link>
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline" className="text-xs">{String(row.statusLabel ?? row.statusCode ?? '—')}</Badge>
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline" className="text-xs">{String(row.priorityLabel ?? row.priorityCode ?? '—')}</Badge>
                  </TableCell>
                  <TableCell className={late ? 'text-destructive' : 'text-foreground'}>
                    {fmtDate(String(row.dueDate ?? ""))}
                  </TableCell>
                  <TableCell className="text-foreground text-sm">
                    {String(row.assignedName || row.assignedEmail || '—')}
                  </TableCell>
                  <TableCell>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon" className="h-7 w-7">
                          <MoreHorizontal className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem asChild>
                          <Link to={`/actions/${row.id}`}>View</Link>
                        </DropdownMenuItem>
                        {canWrite && (
                          <DropdownMenuItem asChild>
                            <Link to={`/actions/${row.id}/edit`}>Edit</Link>
                          </DropdownMenuItem>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </div>
      )}
      {status === 'success' && <ListPager page={page} totalPages={totalPages} onPage={setPage} />}
    </div>
  )
}
