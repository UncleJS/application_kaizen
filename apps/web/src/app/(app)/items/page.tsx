'use client'

import { useState, useMemo } from 'react'
import Link from 'next/link'
import { useQuery } from '@/hooks/use-api'
import { api } from '@/lib/api'
import { fmtDate, isOverdue } from '@/lib/utils'
import { PageHeader } from '@/components/shared/page-header'
import { EmptyState } from '@/components/shared/empty-state'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Table, TableHeader, TableBody, TableRow, TableHead, TableCell,
} from '@/components/ui/table'
import { PlusCircle, Search, ClipboardList, ArrowUpDown, ArrowUp, ArrowDown } from 'lucide-react'

type SortKey = 'title' | 'itemTypeCode' | 'statusCode' | 'priorityCode' | 'dueDate' | 'assignedEmail'
type SortDir = 'asc' | 'desc'

const COLUMNS: { key: SortKey; label: string }[] = [
  { key: 'title',         label: 'Title'    },
  { key: 'itemTypeCode',  label: 'Type'     },
  { key: 'statusCode',    label: 'Status'   },
  { key: 'priorityCode',  label: 'Priority' },
  { key: 'dueDate',       label: 'Due'      },
  { key: 'assignedEmail', label: 'Assigned' },
]

export default function ItemsPage() {
  const [search, setSearch]     = useState('')
  const [sortKey, setSortKey]   = useState<SortKey>('title')
  const [sortDir, setSortDir]   = useState<SortDir>('asc')

  const { status, data } = useQuery(() => api.items.list(), [])
  const rows: any[] = (data as any)?.data ?? []

  function handleSort(key: SortKey) {
    if (key === sortKey) {
      setSortDir(d => d === 'asc' ? 'desc' : 'asc')
    } else {
      setSortKey(key)
      setSortDir('asc')
    }
  }

  const sorted = useMemo(() => {
    const filtered = rows.filter(r =>
      !search || r.title?.toLowerCase().includes(search.toLowerCase()),
    )
    return [...filtered].sort((a, b) => {
      const av = (a[sortKey] ?? '').toString().toLowerCase()
      const bv = (b[sortKey] ?? '').toString().toLowerCase()
      return sortDir === 'asc' ? av.localeCompare(bv) : bv.localeCompare(av)
    })
  }, [rows, search, sortKey, sortDir])

  function SortIcon({ col }: { col: SortKey }) {
    if (col !== sortKey) return <ArrowUpDown className="h-3 w-3 ml-1 opacity-40" />
    return sortDir === 'asc'
      ? <ArrowUp className="h-3 w-3 ml-1 text-primary" />
      : <ArrowDown className="h-3 w-3 ml-1 text-primary" />
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="Items"
        description="Improvement ideas, problems, and incidents"
        action={
          <Link href="/items/new">
            <Button size="sm" className="gap-1.5">
              <PlusCircle className="h-4 w-4" /> New Item
            </Button>
          </Link>
        }
      />

      {/* Search */}
      <div className="relative max-w-sm">
        <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground pointer-events-none" />
        <Input
          className="pl-8"
          placeholder="Search items…"
          value={search}
          onChange={e => setSearch(e.target.value)}
        />
      </div>

      {/* Loading */}
      {(status === 'loading' || status === 'idle') && (
        <p className="text-sm text-muted-foreground">Loading…</p>
      )}

      {/* Error */}
      {status === 'error' && (
        <p className="text-sm text-destructive">Failed to load items.</p>
      )}

      {/* Table */}
      {status === 'success' && (
        <Card>
          <CardContent className="p-0">
            {sorted.length === 0
              ? (
                <EmptyState
                  icon={ClipboardList}
                  title={search ? 'No items match your search' : 'No items yet'}
                  description={search ? 'Try a different search term.' : 'Create your first improvement item to get started.'}
                  action={
                    !search
                      ? <Link href="/items/new"><Button size="sm" variant="outline" className="gap-1.5"><PlusCircle className="h-4 w-4" /> New Item</Button></Link>
                      : undefined
                  }
                />
              )
              : (
                <Table>
                  <TableHeader>
                    <TableRow className="hover:bg-transparent border-b border-border/60">
                      {COLUMNS.map(col => (
                        <TableHead key={col.key}>
                          <button
                            onClick={() => handleSort(col.key)}
                            className="flex items-center text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
                          >
                            {col.label}
                            <SortIcon col={col.key} />
                          </button>
                        </TableHead>
                      ))}
                      <TableHead />
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {sorted.map((item: any) => (
                      <TableRow key={item.id}>
                        <TableCell className="font-medium">
                          <Link
                            href={`/items/${item.id}`}
                            className="hover:text-primary transition-colors"
                          >
                            {item.title}
                          </Link>
                        </TableCell>
                        <TableCell className="text-muted-foreground text-xs">
                          {item.itemTypeCode ?? '—'}
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className="text-xs">
                            {item.statusCode}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-muted-foreground text-xs">
                          {item.priorityCode ?? '—'}
                        </TableCell>
                        <TableCell className={`text-xs ${isOverdue(item.dueDate) ? 'text-destructive' : 'text-muted-foreground'}`}>
                          {fmtDate(item.dueDate)}
                        </TableCell>
                        <TableCell className="text-muted-foreground text-xs">
                          {item.assignedFirstName
                            ? `${item.assignedFirstName} ${item.assignedLastName ?? ''}`.trim()
                            : (item.assignedEmail ?? '—')
                          }
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-1">
                            <Link href={`/items/${item.id}`}>
                              <Button variant="ghost" size="sm" className="h-7 px-2 text-xs">View</Button>
                            </Link>
                            <Link href={`/items/${item.id}/edit`}>
                              <Button variant="ghost" size="sm" className="h-7 px-2 text-xs">Edit</Button>
                            </Link>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )
            }
          </CardContent>
        </Card>
      )}
    </div>
  )
}
