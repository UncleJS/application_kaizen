import { useState } from 'react'
import { useAuth } from '@/lib/auth-context'
import { hasRole } from '@/lib/utils'
import { useQuery } from '@/hooks/use-api'
import { api, unwrapList, unwrapPagination } from '@/lib/api'
import { ListPager } from '@/components/shared/list-pager'
import { PageHeader } from '@/components/shared/page-header'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import {
  Table, TableHeader, TableBody, TableRow, TableHead, TableCell,
} from '@/components/ui/table'
import { PlusCircle, Pencil, Archive } from 'lucide-react'
import { Link } from 'react-router-dom'

export default function AdminTenantsPage() {
  const auth = useAuth()
  const isSuperAdmin = auth.status === 'authenticated' && hasRole((auth as { status: 'authenticated'; user: { roleCode: string } }).user.roleCode, 'super_admin')
  const [page, setPage] = useState(1)

  const { status, data, refetch } = useQuery(() => api.tenants.list({ page }), [page])
  const rows: Record<string, unknown>[] = unwrapList(data)
  const { totalPages } = unwrapPagination(data)

  const [archiving, setArchiving] = useState<number | null>(null)

  async function handleArchive(id: number, name: string) {
    if (!confirm(`Archive tenant "${name}"? This cannot be undone easily.`)) return
    setArchiving(id)
    try {
      await api.tenants.archive(id)
      refetch()
    } catch (err: unknown) {
      alert((err as Error).message ?? 'Failed to archive tenant')
    } finally {
      setArchiving(null)
    }
  }

  if (!isSuperAdmin) {
    return (
      <div className="py-12 text-center text-foreground text-sm">
        Access restricted to super admins.
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Tenants"
        description="Manage all workspaces (super admin only)"
        action={
          <Link to="/admin/tenants/new">
            <Button size="sm" className="gap-1.5">
              <PlusCircle className="h-4 w-4" />
              New Tenant
            </Button>
          </Link>
        }
      />

      {status === 'loading' && <p className="text-sm text-foreground">Loading…</p>}
      {status === 'error'   && <p className="text-sm text-destructive">Failed to load tenants.</p>}

      {status === 'success' && (
        <div className="rounded-md border border-border/60 overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Slug</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="w-24 text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row: Record<string, unknown>) => (
                <TableRow key={String(row.id ?? "")} className={row.archivedAt ? 'opacity-50' : ''}>
                  <TableCell className="font-medium">{String(row.name ?? "")}</TableCell>
                  <TableCell className="text-foreground font-mono text-sm">{String(row.slug ?? "")}</TableCell>
                  <TableCell>
                    <Badge variant={row.isActive && !row.archivedAt ? 'outline' : 'secondary'} className="text-xs">
                      {row.archivedAt ? 'Archived' : row.isActive ? 'Active' : 'Inactive'}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex items-center justify-end gap-1">
                      <Link to={`/admin/tenants/${row.id}/edit`}>
                        <Button variant="ghost" size="icon" className="h-8 w-8">
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                      </Link>
                      {!row.archivedAt && (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-destructive hover:text-destructive"
                          disabled={archiving === row.id}
                          onClick={() => handleArchive(row.id as number, row.name as string)}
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
                  <TableCell colSpan={4} className="text-center py-12 text-foreground text-sm">
                    No tenants found.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      )}
      {status === 'success' && (
        <ListPager page={page} totalPages={totalPages} onPage={setPage} />
      )}
    </div>
  )
}
