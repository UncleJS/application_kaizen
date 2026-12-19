import { useState } from 'react'
import { useQuery } from '@/hooks/use-api'
import { useAuth } from '@/lib/auth-context'
import { api, listAllUsers, unwrapList } from '@/lib/api'
import { PageHeader } from '@/components/shared/page-header'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import {
  Table, TableHeader, TableBody, TableRow, TableHead, TableCell,
} from '@/components/ui/table'
import { PlusCircle, Pencil, UserX } from 'lucide-react'
import { Link } from 'react-router-dom'
import { roleLabel } from '@/lib/roles'

const ROLE_COLORS: Record<string, string> = {
  super_admin: 'bg-purple-600/20 text-purple-700 dark:text-purple-300 border-purple-600/40',
  admin:       'bg-blue-600/20 text-blue-700 dark:text-blue-300 border-blue-600/40',
  manager:     'bg-amber-600/20 text-amber-700 dark:text-amber-300 border-amber-600/40',
  contributor: 'bg-green-600/20 text-green-700 dark:text-green-300 border-green-600/40',
  viewer:      'bg-zinc-600/20 text-foreground border-zinc-600/40',
}

export default function AdminUsersPage() {
  const auth = useAuth()
  const authUser = auth.status === 'authenticated' ? auth.user : null
  const isSuperAdmin = authUser?.isSuperAdmin === true
  const [removing, setRemoving] = useState<number | null>(null)

  const { status, data, refetch } = useQuery(() => listAllUsers(), [])
  const rows: Record<string, unknown>[] = unwrapList(data)

  async function handleRemove(userId: number, name: string) {
    if (!confirm(`Remove ${name} from this tenant?`)) return
    setRemoving(userId)
    try {
      await api.users.remove(userId)
      refetch()
    } catch (err: unknown) {
      alert((err as Error).message ?? 'Failed to remove user')
    } finally {
      setRemoving(null)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Users"
        description={
          isSuperAdmin
            ? 'All users across all workspaces (super admin view)'
            : 'Manage team members and their roles in this workspace'
        }
        action={
          <Link to="/admin/users/new">
            <Button size="sm" className="gap-1.5">
              <PlusCircle className="h-4 w-4" />
              Add User
            </Button>
          </Link>
        }
      />

      {(status === 'loading' || status === 'idle') && (
        <p className="text-sm text-foreground">Loading…</p>
      )}

      {status === 'error' && (
        <p className="text-sm text-destructive">Failed to load users.</p>
      )}

      {status === 'success' && (
        <div className="rounded-md border border-border/60 overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Email</TableHead>
                {isSuperAdmin && <TableHead>Tenant</TableHead>}
                <TableHead>Role</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="w-24 text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row: Record<string, unknown>) => (
                <TableRow key={String(row.id ?? '')}>
                  <TableCell className="font-medium">
                    {String(row.firstName ?? '')} {String(row.lastName ?? '')}
                  </TableCell>
                  <TableCell className="text-foreground text-sm">{String(row.email ?? '')}</TableCell>
                  {isSuperAdmin && (
                    <TableCell className="text-foreground text-sm">
                      <span className="font-mono text-xs bg-muted px-1.5 py-0.5 rounded">
                        {String(row.tenantName ?? '—')}
                      </span>
                    </TableCell>
                  )}
                  <TableCell>
                    <span className={`inline-block text-[11px] font-semibold px-1.5 py-0.5 rounded border leading-none ${ROLE_COLORS[row.roleCode as string] ?? ROLE_COLORS.viewer}`}>
                      {roleLabel(String(row.roleCode ?? ''))}
                    </span>
                  </TableCell>
                  <TableCell>
                    <Badge variant={row.isActive ? 'outline' : 'secondary'} className="text-xs">
                      {row.isActive ? 'Active' : 'Inactive'}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex items-center justify-end gap-1">
                      <Link to={`/admin/users/${row.id}/edit`}>
                        <Button variant="ghost" size="icon" className="h-8 w-8">
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                      </Link>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-destructive hover:text-destructive"
                        disabled={removing === (row.id as number) || row.id === authUser?.sub}
                        onClick={() => handleRemove(row.id as number, `${String(row.firstName ?? '')} ${String(row.lastName ?? '')}`)}
                      >
                        <UserX className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
              {rows.length === 0 && (
                <TableRow>
                  <TableCell colSpan={isSuperAdmin ? 6 : 5} className="text-center py-12 text-foreground text-sm">
                    No users found.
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
