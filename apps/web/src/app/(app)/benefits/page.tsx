import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { BarChart3, PlusCircle, Search } from 'lucide-react'
import { useAuth } from '@/lib/auth-context'
import { useQuery } from '@/hooks/use-api'
import { api, listAllItems, unwrapList, unwrapPagination } from '@/lib/api'
import { ListPager } from '@/components/shared/list-pager'
import { hasRole } from '@/lib/utils'
import { PageHeader } from '@/components/shared/page-header'
import { EmptyState } from '@/components/shared/empty-state'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Table, TableHeader, TableBody, TableRow, TableHead, TableCell,
} from '@/components/ui/table'

function buildMap(arr: Record<string, unknown>[]): Record<number, string> {
  const m: Record<number, string> = {}
  for (const x of arr ?? []) m[Number(x.id)] = String(x.label ?? x.name ?? x.title ?? x.id)
  return m
}

function buildUserMap(arr: Record<string, unknown>[]): Record<number, string> {
  const m: Record<number, string> = {}
  for (const x of arr ?? []) {
    m[Number(x.id)] = `${x.firstName ?? ''} ${x.lastName ?? ''}`.trim() || String(x.email ?? x.id)
  }
  return m
}

export default function BenefitsPage() {
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const auth = useAuth()
  const authUser = auth.status === 'authenticated' ? auth.user : null
  const canWrite = authUser ? hasRole(authUser.roleCode, 'contributor') : false

  const { status, data } = useQuery(() => api.benefits.list({ page }), [page])
  const { data: itemsData } = useQuery(() => listAllItems(), [])
  const { data: typesData } = useQuery(() => api.lookups.benefitTypes(), [])
  const { data: usersData } = useQuery(() => api.lookups.users(), [])

  const rows = unwrapList(data)
  const { totalPages } = unwrapPagination(data)
  const itemMap = buildMap(unwrapList(itemsData))
  const typeMap = buildMap(unwrapList(typesData))
  const userMap = buildUserMap(unwrapList(usersData))

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return rows
    return rows.filter((r) => {
      const hay = [
        itemMap[Number(r.itemId ?? 0)] ?? '',
        typeMap[Number(r.benefitTypeId ?? 0)] ?? '',
        String(r.description ?? ''),
      ].join(' ').toLowerCase()
      return hay.includes(q)
    })
  }, [rows, search, itemMap, typeMap])

  return (
    <div className="space-y-4">
      <PageHeader
        title="Benefits"
        description="Track measured benefits against improvement items"
        action={canWrite ? (
          <Link to="/benefits/new">
            <Button size="sm" className="gap-1.5">
              <PlusCircle className="h-4 w-4" /> New Benefit
            </Button>
          </Link>
        ) : undefined}
      />

      <div className="relative max-w-sm">
        <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-foreground pointer-events-none" />
        <Input
          className="pl-8"
          placeholder="Search benefits…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {(status === 'loading' || status === 'idle') && (
        <p className="text-sm text-foreground">Loading…</p>
      )}
      {status === 'error' && <p className="text-sm text-destructive">Failed to load.</p>}

      {status === 'success' && (
        <>
        <Card>
          <CardContent className="p-0">
            {filtered.length === 0 ? (
              <EmptyState
                icon={BarChart3}
                title={search ? 'No benefits match your search' : 'No benefits yet'}
                description={search ? 'Try a different search term.' : 'Record a benefit against an improvement item.'}
                action={!search && canWrite ? (
                  <Link to="/benefits/new">
                    <Button size="sm" variant="outline" className="gap-1.5">
                      <PlusCircle className="h-4 w-4" /> New Benefit
                    </Button>
                  </Link>
                ) : undefined}
              />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Item</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Actual</TableHead>
                    <TableHead>Target</TableHead>
                    <TableHead>Assigned</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map((row) => (
                    <TableRow key={String(row.id ?? '')}>
                      <TableCell className="font-medium">
                        <Link to={`/benefits/${row.id}`} className="hover:text-primary transition-colors">
                          {itemMap[Number(row.itemId ?? 0)] || `Item #${String(row.itemId ?? '')}`}
                        </Link>
                      </TableCell>
                      <TableCell className="text-xs">{typeMap[Number(row.benefitTypeId ?? 0)] || '—'}</TableCell>
                      <TableCell className="text-xs">{String(row.actualValue ?? '—')}</TableCell>
                      <TableCell className="text-xs">{String(row.targetValue ?? '—')}</TableCell>
                      <TableCell className="text-xs">{userMap[Number(row.assignedTo ?? 0)] || '—'}</TableCell>
                      <TableCell>
                        <Badge variant="outline" className="text-xs">
                          {row.verifiedBy ? 'Verified' : 'Open'}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <Link to={`/benefits/${row.id}`}>
                          <Button variant="ghost" size="sm" className="h-7 px-2 text-xs">View</Button>
                        </Link>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
        <ListPager page={page} totalPages={totalPages} onPage={setPage} />
        </>
      )}
    </div>
  )
}
