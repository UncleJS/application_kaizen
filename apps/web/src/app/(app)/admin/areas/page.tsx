import { useState } from 'react'
import { useQuery } from '@/hooks/use-api'
import { api, unwrapList } from '@/lib/api'
import { PageHeader } from '@/components/shared/page-header'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import {
  Table, TableHeader, TableBody, TableRow, TableHead, TableCell,
} from '@/components/ui/table'
import { PlusCircle, Pencil, Archive } from 'lucide-react'
import { useRequireAuth } from '@/lib/auth-context'
import { Link } from 'react-router-dom'
import { areaPath, toAreaNode } from '@/lib/org-tree'

export default function AdminAreasPage() {
  const user = useRequireAuth()
  const isSuperAdmin = user.isSuperAdmin
  const { status, data, refetch } = useQuery(() => api.areas.list(), [])
  const rows: Record<string, unknown>[] = unwrapList(data)
  const areaNodes = rows.map(toAreaNode)
  const areaIds = new Set(areaNodes.map(a => a.id))
  function parentLabel(row: Record<string, unknown>): string {
    const parentId = toAreaNode(row).parentId
    if (parentId === null) return '—'
    return areaIds.has(parentId) ? areaPath(areaNodes, parentId) : 'Archived area'
  }
  const [archiving, setArchiving] = useState<number | null>(null)

  async function handleArchive(id: number, name: string) {
    if (!confirm(`Archive area "${name}"?`)) return
    setArchiving(id)
    try {
      await api.areas.archive(id)
      refetch()
    } catch (err: unknown) {
      alert((err as Error).message ?? 'Failed to archive area')
    } finally {
      setArchiving(null)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Process Areas"
        description={`Manage factory and office areas for ${user.tenantName}`}
        action={
          <Link to="/admin/areas/new">
            <Button size="sm" className="gap-1.5">
              <PlusCircle className="h-4 w-4" />
              New Area
            </Button>
          </Link>
        }
      />

      {status === 'loading' && <p className="text-sm text-foreground">Loading…</p>}
      {status === 'error'   && <p className="text-sm text-destructive">Failed to load areas.</p>}

      {status === 'success' && (
        <div className="rounded-md border border-border/60 overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Parent area</TableHead>
                <TableHead>Description</TableHead>
                {isSuperAdmin && <TableHead>Tenant</TableHead>}
                <TableHead>Status</TableHead>
                <TableHead className="w-24 text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row: Record<string, unknown>) => (
                <TableRow key={String(row.id ?? "")} className={row.archivedAt ? 'opacity-50' : ''}>
                  <TableCell className="font-medium">{String(row.name ?? "")}</TableCell>
                  <TableCell className="text-foreground text-sm">{parentLabel(row)}</TableCell>
                  <TableCell className="text-foreground text-sm">{String(row.description ?? '—')}</TableCell>
                  {isSuperAdmin && (
                    <TableCell className="text-foreground text-sm">
                      <span className="font-mono text-xs bg-muted px-1.5 py-0.5 rounded">
                        {String(row.tenantName ?? '—')}
                      </span>
                    </TableCell>
                  )}
                  <TableCell>
                    <Badge variant={row.isActive && !row.archivedAt ? 'outline' : 'secondary'} className="text-xs">
                      {row.archivedAt ? 'Archived' : row.isActive ? 'Active' : 'Inactive'}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex items-center justify-end gap-1">
                      {!row.archivedAt && (
                        <Link to={`/admin/areas/${row.id}/edit`}>
                          <Button variant="ghost" size="icon" className="h-8 w-8">
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                        </Link>
                      )}
                      {!row.archivedAt && (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-destructive hover:text-destructive"
                          disabled={archiving === row.id}
                           onClick={() => handleArchive(row.id as number, String(row.name ?? ''))}
                        >
                          <Archive className="h-3.5 w-3.5" />
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
              {rows.length === 0 && (
                <TableRow>
                  <TableCell colSpan={isSuperAdmin ? 6 : 5} className="text-center py-12 text-foreground text-sm">
                    No areas found. Create your first area.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  )
}
