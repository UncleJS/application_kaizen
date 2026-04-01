'use client'

import { useState, useMemo } from 'react'
import Link from 'next/link'
import { useQuery } from '@/hooks/use-api'
import { api } from '@/lib/api'
import { fmtDate, isOverdue, hasRole } from '@/lib/utils'
import { useAuth } from '@/lib/auth-context'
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

type SortKey = 'title' | 'itemType' | 'status' | 'priority' | 'dueDate' | 'assigned'
type SortDir = 'asc' | 'desc'

function buildMap(arr: any[]): Record<number, string> {
  const m: Record<number, string> = {}
  for (const x of arr ?? []) m[x.id] = x.label ?? x.name ?? x.email ?? String(x.id)
  return m
}

function buildUserMap(arr: any[]): Record<number, string> {
  const m: Record<number, string> = {}
  for (const x of arr ?? []) {
    m[x.id] = `${x.firstName ?? ''} ${x.lastName ?? ''}`.trim() || x.email || String(x.id)
  }
  return m
}

export default function ItemsPage() {
  const [search, setSearch]   = useState('')
  const [sortKey, setSortKey] = useState<SortKey>('title')
  const [sortDir, setSortDir] = useState<SortDir>('asc')

  const { status: authStatus, user: authUser } = useAuth() as any
  const canWrite  = authUser ? hasRole(authUser.roleCode, 'contributor') : false
  const canDelete = authUser ? hasRole(authUser.roleCode, 'manager') : false

  const { status, data }        = useQuery(() => api.items.list(), [])
  const { data: typesData }     = useQuery(() => api.lookups.itemTypes(), [])
  const { data: priData }       = useQuery(() => api.lookups.priorities(), [])
  const { data: statusData }    = useQuery(() => api.lookups.statuses('item'), [])
  const { data: usersData }     = useQuery(() => api.lookups.users(), [])

  const rows: any[] = (data as any)?.data ?? []

  const typeMap   = buildMap    ((typesData   as any)?.data)
  const priMap    = buildMap    ((priData     as any)?.data)
  const statMap   = buildMap    ((statusData  as any)?.data)
  const userMap   = buildUserMap((usersData   as any)?.data)

  function resolve(item: any): Record<SortKey, string> {
    return {
      title:    item.title ?? '',
      itemType: typeMap[item.itemTypeId] ?? '',
      status:   statMap[item.statusId]   ?? '',
      priority: priMap[item.priorityId]  ?? '',
      dueDate:  item.dueDate ?? '',
      assigned: userMap[item.assignedTo] ?? '',
    }
  }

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
      const av = resolve(a)[sortKey].toLowerCase()
      const bv = resolve(b)[sortKey].toLowerCase()
      return sortDir === 'asc' ? av.localeCompare(bv) : bv.localeCompare(av)
    })
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, search, sortKey, sortDir, typeMap, priMap, statMap, userMap])

  function SortIcon({ col }: { col: SortKey }) {
    if (col !== sortKey) return <ArrowUpDown className="h-3 w-3 ml-1 opacity-40" />
    return sortDir === 'asc'
      ? <ArrowUp className="h-3 w-3 ml-1 text-primary" />
      : <ArrowDown className="h-3 w-3 ml-1 text-primary" />
  }

  const COLUMNS: { key: SortKey; label: string }[] = [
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
          <Link href="/items/new">
            <Button size="sm" className="gap-1.5">
              <PlusCircle className="h-4 w-4" /> New Item
            </Button>
          </Link>
        ) : undefined}
      />

      <div className="relative max-w-sm">
        <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground pointer-events-none" />
        <Input
          className="pl-8"
          placeholder="Search items…"
          value={search}
          onChange={e => setSearch(e.target.value)}
        />
      </div>

      {(status === 'loading' || status === 'idle') && (
        <p className="text-sm text-muted-foreground">Loading…</p>
      )}
      {status === 'error' && (
        <p className="text-sm text-destructive">Failed to load items.</p>
      )}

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
                    !search && canWrite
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
                    {sorted.map((item: any) => {
                      const r = resolve(item)
                      return (
                        <TableRow key={item.id}>
                          <TableCell className="font-medium">
                            <Link href={`/items/${item.id}`} className="hover:text-primary transition-colors">
                              {item.title}
                            </Link>
                          </TableCell>
                          <TableCell className="text-muted-foreground text-xs">
                            {r.itemType || '—'}
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline" className="text-xs">
                              {r.status || '—'}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-muted-foreground text-xs">
                            {r.priority || '—'}
                          </TableCell>
                          <TableCell className={`text-xs ${isOverdue(item.dueDate) ? 'text-destructive' : 'text-muted-foreground'}`}>
                            {fmtDate(item.dueDate)}
                          </TableCell>
                          <TableCell className="text-muted-foreground text-xs">
                            {r.assigned || '—'}
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="flex items-center justify-end gap-1">
                              <Link href={`/items/${item.id}`}>
                                <Button variant="ghost" size="sm" className="h-7 px-2 text-xs">View</Button>
                              </Link>
                              {canWrite && (
                                <Link href={`/items/${item.id}/edit`}>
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
      )}
    </div>
  )
}
