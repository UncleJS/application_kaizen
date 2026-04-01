'use client'

import { useState, useMemo } from 'react'
import Link from 'next/link'
import { useQuery } from '@/hooks/use-api'
import { api } from '@/lib/api'
import { fmtDate, hasRole } from '@/lib/utils'
import { useAuth } from '@/lib/auth-context'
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
  PlusCircle, Search, Zap, ArrowUpDown, ArrowUp, ArrowDown, MoreHorizontal,
} from 'lucide-react'

type SortKey = 'title' | 'statusCode' | 'facilitatorEmail' | 'startDate' | 'endDate'
type SortDir = 'asc' | 'desc'

const COLUMNS: { key: SortKey; label: string }[] = [
  { key: 'title',             label: 'Event'       },
  { key: 'statusCode',        label: 'Status'      },
  { key: 'facilitatorEmail',  label: 'Facilitator' },
  { key: 'startDate',         label: 'Start'       },
  { key: 'endDate',           label: 'End'         },
]

function SortIcon({ col, sortKey, dir }: { col: SortKey; sortKey: SortKey; dir: SortDir }) {
  if (col !== sortKey) return <ArrowUpDown className="ml-1 h-3.5 w-3.5 opacity-40" />
  return dir === 'asc'
    ? <ArrowUp   className="ml-1 h-3.5 w-3.5 text-primary" />
    : <ArrowDown className="ml-1 h-3.5 w-3.5 text-primary" />
}

export default function KaizenPage() {
  const [search,  setSearch]  = useState('')
  const [sortKey, setSortKey] = useState<SortKey>('startDate')
  const [sortDir, setSortDir] = useState<SortDir>('desc')

  const { status: authStatus, user: authUser } = useAuth() as any
  const canWrite  = authUser ? hasRole(authUser.roleCode, 'contributor') : false
  const canDelete = authUser ? hasRole(authUser.roleCode, 'manager') : false

  const { status, data } = useQuery(() => api.kaizen.list(), [])
  const rows: any[] = (data as any)?.data ?? []

  const sorted = useMemo(() => {
    const filtered = rows.filter(r =>
      !search || r.title?.toLowerCase().includes(search.toLowerCase()),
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
        title="Kaizen Events"
        description="Plan, run, and track structured Kaizen improvement events."
        action={canWrite ? (
          <Button asChild size="sm">
            <Link href="/kaizen/new"><PlusCircle className="mr-2 h-4 w-4" />New Event</Link>
          </Button>
        ) : undefined}
      />

      {/* Search */}
      <div className="relative max-w-sm">
        <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
        <Input
          className="pl-8"
          placeholder="Search events…"
          value={search}
          onChange={e => setSearch(e.target.value)}
        />
      </div>

      {/* Table */}
      {status === 'loading' || status === 'idle' ? (
        <div className="py-20 text-center text-sm text-muted-foreground">Loading…</div>
      ) : sorted.length === 0 ? (
        <EmptyState
          icon={Zap}
          title="No Kaizen events"
          description="Create your first Kaizen event to start running structured improvement workshops."
          action={canWrite ? <Button asChild size="sm"><Link href="/kaizen/new"><PlusCircle className="mr-2 h-4 w-4" />New Event</Link></Button> : undefined}
        />
      ) : (
        <div className="rounded-md border border-border overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                {COLUMNS.map(col => (
                  <TableHead key={col.key}>
                    <button
                      className="flex items-center text-xs font-semibold uppercase tracking-wide hover:text-foreground transition-colors"
                      onClick={() => toggleSort(col.key)}
                    >
                      {col.label}
                      <SortIcon col={col.key} sortKey={sortKey} dir={sortDir} />
                    </button>
                  </TableHead>
                ))}
                <TableHead className="w-10" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {sorted.map((row: any) => (
                <TableRow key={row.id} className="hover:bg-accent/30">
                  <TableCell className="font-medium max-w-[200px] truncate">
                    <Link href={`/kaizen/${row.id}`} className="hover:underline text-foreground">
                      {row.title}
                    </Link>
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline" className="text-xs">{row.statusCode ?? '—'}</Badge>
                  </TableCell>
                  <TableCell className="text-muted-foreground text-sm">{row.facilitatorEmail ?? '—'}</TableCell>
                  <TableCell className="text-muted-foreground text-sm">{fmtDate(row.startDate)}</TableCell>
                  <TableCell className="text-muted-foreground text-sm">{fmtDate(row.endDate)}</TableCell>
                  <TableCell>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon" className="h-7 w-7">
                          <MoreHorizontal className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem asChild>
                          <Link href={`/kaizen/${row.id}`}>View</Link>
                        </DropdownMenuItem>
                        {canWrite && (
                          <DropdownMenuItem asChild>
                            <Link href={`/kaizen/${row.id}/edit`}>Edit</Link>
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
  )
}
