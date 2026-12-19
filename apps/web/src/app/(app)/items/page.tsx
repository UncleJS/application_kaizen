import { useState } from 'react'
import { useDebouncedValue, useQuery } from '@/hooks/use-api'
import { api, unwrapList, unwrapPagination } from '@/lib/api'
import { ListPager } from '@/components/shared/list-pager'
import { fmtDate, isOverdue, hasRole } from '@/lib/utils'
import { PageHeader } from '@/components/shared/page-header'
import { EmptyState } from '@/components/shared/empty-state'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Table, TableHeader, TableBody, TableRow, TableHead, TableCell,
} from '@/components/ui/table'
import { ITEM_DONE_STATUSES } from '@kaizen/shared'
import { PlusCircle, Search, ClipboardList, ArrowUpDown, ArrowUp, ArrowDown } from 'lucide-react'
import { useAuth } from '@/lib/auth-context'
import { Link, useSearchParams } from 'react-router-dom'

// Sorting runs on the server across every page (GET /items?sort=&order=).
type SortKey = 'ref' | 'title' | 'itemType' | 'status' | 'priority' | 'dueDate' | 'assigned'
type SortDir = 'asc' | 'desc'

function buildMap(arr: Record<string, unknown>[]): Record<number, string> {
  const m: Record<number, string> = {}
  for (const x of arr ?? []) m[x.id as number] = String(x.label ?? x.name ?? x.email ?? String(x.id))
  return m
}

function buildUserMap(arr: Record<string, unknown>[]): Record<number, string> {
  const m: Record<number, string> = {}
  for (const x of arr ?? []) {
    m[x.id as number] = `${x.firstName ?? ''} ${x.lastName ?? ''}`.trim() || String(x.email ?? x.id)
  }
  return m
}

export default function ItemsPage() {
  const [searchParams] = useSearchParams()
  const mine = searchParams.get('mine') === '1'
  const [search, setSearch]   = useState('')
  const debouncedSearch = useDebouncedValue(search, 300)
  const [page, setPage]       = useState(1)
  const [sortKey, setSortKey] = useState<SortKey>('title')
  const [sortDir, setSortDir] = useState<SortDir>('asc')

  const auth    = useAuth()
  const authUser = auth.status === 'authenticated' ? auth.user : null
  const canWrite  = authUser ? hasRole(authUser.roleCode, 'contributor') : false

  const { status, data }        = useQuery(
    () => api.items.list({
      page,
      ...(debouncedSearch.trim() ? { search: debouncedSearch.trim() } : {}),
      ...(mine && authUser ? { assignedTo: authUser.sub } : {}),
      sort:  sortKey,
      order: sortDir,
    }),
    [page, debouncedSearch, mine, authUser?.sub, sortKey, sortDir],
  )
  const { data: typesData }     = useQuery(() => api.lookups.itemTypes(), [])
  const { data: priData }       = useQuery(() => api.lookups.priorities(), [])
  const { data: statusData }    = useQuery(() => api.lookups.statuses('item'), [])
  const { data: usersData }     = useQuery(() => api.lookups.users(), [])

  const rows: Record<string, unknown>[] = unwrapList(data)
  const { totalPages } = unwrapPagination(data)

  const typeMap   = buildMap    (unwrapList(typesData  ))
  const priMap    = buildMap    (unwrapList(priData    ))
  const statMap   = buildMap    (unwrapList(statusData ))
  const userMap   = buildUserMap(unwrapList(usersData  ))
  const statCode: Record<number, string> = {}
  for (const x of unwrapList(statusData) as Record<string, unknown>[]) statCode[x.id as number] = String(x.code ?? '')

  function resolve(item: Record<string, unknown>): Record<SortKey, string> {
    return {
      ref:    String(item.refNumber ?? ''),
      title:  String(item.title ?? ''),
      itemType: typeMap[item.itemTypeId as number] ?? '',
      status:   statMap[item.statusId as number]   ?? '',
      priority: priMap[item.priorityId as number]  ?? '',
      dueDate:  String(item.dueDate ?? ''),
      assigned: userMap[item.assignedTo as number] ?? '',
    }
  }

  function handleSort(key: SortKey) {
    if (key === sortKey) {
      setSortDir(d => d === 'asc' ? 'desc' : 'asc')
    } else {
      setSortKey(key)
      setSortDir('asc')
    }
    setPage(1)
  }

  // Rows arrive already sorted by the server.
  const sorted = rows

  function SortIcon({ col }: { col: SortKey }) {
    if (col !== sortKey) return <ArrowUpDown className="h-3 w-3 ml-1 opacity-40" />
    return sortDir === 'asc'
      ? <ArrowUp className="h-3 w-3 ml-1 text-primary" />
      : <ArrowDown className="h-3 w-3 ml-1 text-primary" />
  }

  const COLUMNS: { key: SortKey; label: string }[] = [
    { key: 'ref',      label: 'Ref'      },
    { key: 'title',    label: 'Title'    },
    { key: 'itemType', label: 'Type'     },
    { key: 'status',   label: 'Status'   },
    { key: 'priority', label: 'Priority' },
    { key: 'dueDate',  label: 'Due'      },
    { key: 'assigned', label: 'Assigned' },
  ]

  return (
    <div className="space-y-4">
      <PageHeader
        title="Items"
        description="Improvement ideas, problems, and incidents"
        action={canWrite ? (
          <Link to="/items/new">
            <Button size="sm" className="gap-1.5">
              <PlusCircle className="h-4 w-4" /> New Item
            </Button>
          </Link>
        ) : undefined}
      />

      <div className="relative max-w-sm">
        <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-foreground pointer-events-none" />
        <Input
          className="pl-8"
          placeholder="Search items…"
          value={search}
          onChange={e => { setSearch(e.target.value); setPage(1) }}
        />
      </div>

      {(status === 'loading' || status === 'idle') && (
        <p className="text-sm text-foreground">Loading…</p>
      )}
      {status === 'error' && (
        <p className="text-sm text-destructive">Failed to load items.</p>
      )}

      {status === 'success' && (
        <>
        <Card>
          <CardContent className="p-0">
            {sorted.length === 0
              ? (
                <EmptyState
                  icon={ClipboardList}
                  title={search ? 'No items match your search' : 'No items yet'}
                  description={search ? 'Try a different search term.' : 'Create your first improvement item to get started.'}
                  action={
                    !search && canWrite
                      ? <Link to="/items/new"><Button size="sm" variant="outline" className="gap-1.5"><PlusCircle className="h-4 w-4" /> New Item</Button></Link>
                      : undefined
                  }
                />
              )
              : (
                <Table>
                  <TableHeader>
                    <TableRow className="hover:bg-transparent border-b border-border/60">
                      {COLUMNS.map(col => (
                        <TableHead key={String(col.key ?? "")}>
                          <button
                            onClick={() => handleSort(col.key)}
                            className="flex items-center text-xs font-medium text-foreground hover:text-foreground transition-colors"
                          >
                            {String(col.label ?? "")}
                            <SortIcon col={col.key} />
                          </button>
                        </TableHead>
                      ))}
                      <TableHead />
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {sorted.map((item: Record<string, unknown>) => {
                      const r = resolve(item)
                      return (
                        <TableRow key={String(item.id ?? "")}>
                          <TableCell className="font-mono text-xs text-foreground whitespace-nowrap">
                            {r.ref || '—'}
                          </TableCell>
                          <TableCell className="font-medium">
                            <Link to={`/items/${item.id}`} className="hover:text-primary transition-colors">
                              {String(item.title ?? "")}
                            </Link>
                          </TableCell>
                          <TableCell className="text-foreground text-xs">
                            {r.itemType || '—'}
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline" className="text-xs">
                              {r.status || '—'}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-foreground text-xs">
                            {r.priority || '—'}
                          </TableCell>
                           <TableCell className={`text-xs ${isOverdue(item.dueDate as string) && !ITEM_DONE_STATUSES.includes(statCode[item.statusId as number] ?? '') ? 'text-destructive' : 'text-foreground'}`}>
                            {fmtDate(String(item.dueDate ?? ""))}
                          </TableCell>
                          <TableCell className="text-foreground text-xs">
                            {r.assigned || '—'}
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="flex items-center justify-end gap-1">
                              <Link to={`/items/${item.id}`}>
                                <Button variant="ghost" size="sm" className="h-7 px-2 text-xs">View</Button>
                              </Link>
                              {canWrite && (
                                <Link to={`/items/${item.id}/edit`}>
                                  <Button variant="ghost" size="sm" className="h-7 px-2 text-xs">Edit</Button>
                                </Link>
                              )}
                            </div>
                          </TableCell>
                        </TableRow>
                      )
                    })}
                  </TableBody>
                </Table>
              )
            }
          </CardContent>
        </Card>
        <ListPager page={page} totalPages={totalPages} onPage={setPage} />
        </>
      )}
    </div>
  )
}
