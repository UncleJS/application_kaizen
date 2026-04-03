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
import {
  Table, TableHeader, TableBody, TableRow, TableHead, TableCell,
} from '@/components/ui/table'
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  PlusCircle, Search, Trash2, ArrowUpDown, ArrowUp, ArrowDown, MoreHorizontal,
} from 'lucide-react'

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

function SortIcon({ col, sortKey, dir }: { col: SortKey; sortKey: SortKey; dir: SortDir }) {
  if (col !== sortKey) return <ArrowUpDown className="ml-1 h-3.5 w-3.5 opacity-40" />
  return dir === 'asc'
    ? <ArrowUp   className="ml-1 h-3.5 w-3.5 text-primary" />
    : <ArrowDown className="ml-1 h-3.5 w-3.5 text-primary" />
}

export default function WastePage() {
  const [search,  setSearch]  = useState('')
  const [sortKey, setSortKey] = useState<SortKey>('observedAt')
  const [sortDir, setSortDir] = useState<SortDir>('desc')

  const auth    = useAuth()
  const authUser = auth.status === 'authenticated' ? auth.user : null
  const canWrite  = authUser ? hasRole(authUser.roleCode, 'contributor') : false

  const { status, data } = useQuery(() => api.waste.list(), [])
  const rows: Record<string, unknown>[] = unwrapList(data)

  const sorted = useMemo(() => {
    const filtered = rows.filter(r =>
      !search || String(r.title ?? '').toLowerCase().includes(search.toLowerCase()),
    )
    return [...filtered].sort((a, b) => {
      const av = a[sortKey] ?? ''
      const bv = b[sortKey] ?? ''
      const cmp = String(av).localeCompare(String(bv))
      return sortDir === 'asc' ? cmp : -cmp
    })
  }, [rows, search, sortKey, sortDir])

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
            <Link href="/waste/new"><PlusCircle className="mr-2 h-4 w-4" />Log Waste</Link>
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
      {status === 'loading' || status === 'idle' ? (
        <div className="py-20 text-center text-sm text-foreground">Loading…</div>
      ) : sorted.length === 0 ? (
        <EmptyState
          icon={Trash2}
          title="No waste observations"
          description="Log your first waste observation to start identifying improvement opportunities."
          action={canWrite ? <Button asChild size="sm"><Link href="/waste/new"><PlusCircle className="mr-2 h-4 w-4" />Log Waste</Link></Button> : undefined}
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
                const wColor = WASTE_COLORS[String(row.wasteTypeCode ?? '').toLowerCase()] ?? ''
                return (
                  <TableRow key={String(row.id ?? "")} className="hover:bg-accent/30">
                    <TableCell className="font-medium max-w-[200px] truncate">
                      <Link href={`/waste/${row.id}`} className="hover:underline text-foreground">
                        {String(row.title ?? "")}
                      </Link>
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className={`text-xs capitalize ${wColor}`}>
                        {String(row.wasteTypeCode ?? '—')}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className="text-xs">{String(row.categoryCode ?? '—')}</Badge>
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className="text-xs">{String(row.severityCode ?? '—')}</Badge>
                    </TableCell>
                    <TableCell className="text-foreground text-sm">{String(row.areaName ?? '—')}</TableCell>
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
                            <Link href={`/waste/${row.id}`}>View</Link>
                          </DropdownMenuItem>
                          {canWrite && (
                            <DropdownMenuItem asChild>
                              <Link href={`/waste/${row.id}/edit`}>Edit</Link>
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
    </div>
  )
}
