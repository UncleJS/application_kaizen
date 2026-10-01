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
  PlusCircle, Search, Trash2, ArrowUpDown, ArrowUp, ArrowDown, MoreHorizontal,
} from 'lucide-react'
import { Link } from 'react-router-dom'

// Muda → destructive-ish, Muri → warning, Mura → blue
const WASTE_COLORS: Record<string, string> = {
  muda: 'text-destructive border-destructive/50',
  muri: 'text-yellow-400 border-yellow-400/50',
  mura: 'text-blue-400 border-blue-400/50',
}

type SortKey = 'title' | 'wasteTypeCode' | 'categoryCode' | 'severityCode' | 'observedAt' | 'areaName'
type SortDir = 'asc' | 'desc'

const COLUMNS: { key: SortKey; label: string }[] = [
  { key: 'title',        label: 'Observation'  },
  { key: 'wasteTypeCode', label: 'Type'        },
  { key: 'categoryCode', label: 'Category'     },
  { key: 'severityCode', label: 'Severity'     },
  { key: 'areaName',     label: 'Area'         },
  { key: 'observedAt',   label: 'Observed'     },
]

type WasteTypeMeta = { label: string; code: string; threeM: string }

function buildWasteTypeMap(arr: Record<string, unknown>[]): Record<number, WasteTypeMeta> {
  const m: Record<number, WasteTypeMeta> = {}
  for (const x of arr ?? []) {
    const id = Number(x.id ?? 0)
    if (!id) continue
    m[id] = {
      label: String(x.label ?? x.code ?? `#${id}`),
      code: String(x.code ?? ''),
      threeM: String(x.threeM ?? '').toLowerCase(),
    }
  }
  return m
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

function SortIcon({ col, sortKey, dir }: { col: SortKey; sortKey: SortKey; dir: SortDir }) {
  if (col !== sortKey) return <ArrowUpDown className="ml-1 h-3.5 w-3.5 opacity-40" />
  return dir === 'asc'
    ? <ArrowUp   className="ml-1 h-3.5 w-3.5 text-primary" />
    : <ArrowDown className="ml-1 h-3.5 w-3.5 text-primary" />
}

export default function WastePage() {
  const [search,  setSearch]  = useState('')
  const [page, setPage] = useState(1)
  const [sortKey, setSortKey] = useState<SortKey>('observedAt')
  const [sortDir, setSortDir] = useState<SortDir>('desc')

  const auth    = useAuth()
  const authUser = auth.status === 'authenticated' ? auth.user : null
  const canWrite  = authUser ? hasRole(authUser.roleCode, 'contributor') : false

  const { status, data }          = useQuery(() => api.waste.list({ page }), [page])
  const { data: wasteTypesData }  = useQuery(() => api.lookups.wasteTypes(), [])
  const { data: statusData }      = useQuery(() => api.lookups.statuses('item'), [])
  const { data: areasData }       = useQuery(() => api.lookups.areas(), [])

  const rows: Record<string, unknown>[] = unwrapList(data)
  const { totalPages } = unwrapPagination(data)

  const wasteTypeMap = useMemo(() => buildWasteTypeMap(unwrapList(wasteTypesData)), [wasteTypesData])
  const statusMap    = useMemo(() => buildLookupMap(unwrapList(statusData)), [statusData])
  const areaMap      = useMemo(() => buildLookupMap(unwrapList(areasData)), [areasData])

  const sorted = useMemo(() => {
    const q = search.trim().toLowerCase()
    const filtered = rows.filter((r) => {
      if (!q) return true
      const wt = wasteTypeMap[Number(r.wasteTypeId ?? 0)]
      const haystack = [
        String(r.description ?? ''),
        wt?.label ?? '',
        wt?.code ?? '',
        wt?.threeM ?? '',
        statusMap[Number(r.statusId ?? 0)] ?? '',
        areaMap[Number(r.areaId ?? 0)] ?? '',
      ].join(' ').toLowerCase()
      return haystack.includes(q)
    })

    return [...filtered].sort((a, b) => {
      let cmp = 0
      if (sortKey === 'observedAt') {
        const av = new Date(String(a.observedAt ?? '')).getTime() || 0
        const bv = new Date(String(b.observedAt ?? '')).getTime() || 0
        cmp = av - bv
      } else {
        const ax =
          sortKey === 'title' ? String(a.description ?? '') :
          sortKey === 'wasteTypeCode' ? String(wasteTypeMap[Number(a.wasteTypeId ?? 0)]?.label ?? '') :
          sortKey === 'categoryCode' ? String(wasteTypeMap[Number(a.wasteTypeId ?? 0)]?.threeM ?? '') :
          sortKey === 'severityCode' ? String(statusMap[Number(a.statusId ?? 0)] ?? '') :
          String(areaMap[Number(a.areaId ?? 0)] ?? '')
        const bx =
          sortKey === 'title' ? String(b.description ?? '') :
          sortKey === 'wasteTypeCode' ? String(wasteTypeMap[Number(b.wasteTypeId ?? 0)]?.label ?? '') :
          sortKey === 'categoryCode' ? String(wasteTypeMap[Number(b.wasteTypeId ?? 0)]?.threeM ?? '') :
          sortKey === 'severityCode' ? String(statusMap[Number(b.statusId ?? 0)] ?? '') :
          String(areaMap[Number(b.areaId ?? 0)] ?? '')
        cmp = ax.localeCompare(bx)
      }
      return sortDir === 'asc' ? cmp : -cmp
    })
  }, [rows, search, sortKey, sortDir, wasteTypeMap, statusMap, areaMap])

  function toggleSort(key: SortKey) {
    if (sortKey === key) setSortDir(d => d === 'asc' ? 'desc' : 'asc')
    else { setSortKey(key); setSortDir('asc') }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Waste Identification"
        description="Catalog Muda, Muri, and Mura observations across processes and areas."
        action={canWrite ? (
          <Button asChild size="sm">
            <Link to="/waste/new"><PlusCircle className="mr-2 h-4 w-4" />Log Waste</Link>
          </Button>
        ) : undefined}
      />

      {/* Search */}
      <div className="relative max-w-sm">
        <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-foreground" />
        <Input
          className="pl-8"
          placeholder="Search observations…"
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
          icon={Trash2}
          title="No waste observations"
          description="Log your first waste observation to start identifying improvement opportunities."
          action={canWrite ? <Button asChild size="sm"><Link to="/waste/new"><PlusCircle className="mr-2 h-4 w-4" />Log Waste</Link></Button> : undefined}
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
                const wt = wasteTypeMap[Number(row.wasteTypeId ?? 0)]
                const threeM = String(wt?.threeM ?? '').toLowerCase()
                const wColor = WASTE_COLORS[threeM] ?? ''
                return (
                  <TableRow key={String(row.id ?? "")} className="hover:bg-accent/30">
                    <TableCell className="font-medium max-w-[200px] truncate">
                      <Link to={`/waste/${row.id}`} className="hover:underline text-foreground">
                        {String(row.description ?? '').slice(0, 90) || `Waste #${String(row.id ?? '')}`}
                      </Link>
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className={`text-xs capitalize ${wColor}`}>
                        {wt?.label ?? '—'}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className="text-xs uppercase">{threeM || '—'}</Badge>
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className="text-xs">{statusMap[Number(row.statusId ?? 0)] ?? '—'}</Badge>
                    </TableCell>
                    <TableCell className="text-foreground text-sm">{areaMap[Number(row.areaId ?? 0)] ?? '—'}</TableCell>
                    <TableCell className="text-foreground text-sm">{fmtDate(String(row.observedAt ?? ""))}</TableCell>
                    <TableCell>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon" className="h-7 w-7">
                            <MoreHorizontal className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem asChild>
                            <Link to={`/waste/${row.id}`}>View</Link>
                          </DropdownMenuItem>
                          {canWrite && (
                            <DropdownMenuItem asChild>
                              <Link to={`/waste/${row.id}/edit`}>Edit</Link>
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
