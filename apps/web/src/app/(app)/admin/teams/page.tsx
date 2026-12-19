import { useState } from 'react'
import { useQuery } from '@/hooks/use-api'
import { api, listAllUsers, unwrapList } from '@/lib/api'
import { PageHeader } from '@/components/shared/page-header'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import {
  Table, TableHeader, TableBody, TableRow, TableHead, TableCell,
} from '@/components/ui/table'
import { PlusCircle, Pencil, Archive } from 'lucide-react'
import { useRequireAuth } from '@/lib/auth-context'
import { Link } from 'react-router-dom'
import { toUserOption } from '@/lib/org-tree'

export default function AdminTeamsPage() {
  const user = useRequireAuth()
  const isSuperAdmin = user.isSuperAdmin
  const { status, data, refetch } = useQuery(() => api.teams.list(), [])
  const rows: Record<string, unknown>[] = unwrapList(data)
  const usersQ = useQuery(() => listAllUsers(), [])
  const userNames = new Map(unwrapList(usersQ.data).map(r => {
    const u = toUserOption(r)
    return [u.id, u.name] as const
  }))
  function leaderLabel(row: Record<string, unknown>): string {
    if (row.leaderId === null || row.leaderId === undefined) return '—'
    return userNames.get(Number(row.leaderId)) ?? (usersQ.status === 'success' ? 'Archived user' : '…')
  }
  const [archiving, setArchiving] = useState<number | null>(null)

  async function handleArchive(id: number, name: string) {
    if (!confirm(`Archive team "${name}"?`)) return
    setArchiving(id)
    try {
      await api.teams.archive(id)
      refetch()
    } catch (err: unknown) {
      alert((err as Error).message ?? 'Failed to archive team')
    } finally {
      setArchiving(null)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Teams"
        description={`Manage teams for ${user.tenantName}`}
        action={
          <Link to="/admin/teams/new">
            <Button size="sm" className="gap-1.5">
              <PlusCircle className="h-4 w-4" />
              New Team
            </Button>
          </Link>
        }
      />

      {status === 'loading' && <p className="text-sm text-foreground">Loading…</p>}
      {status === 'error'   && <p className="text-sm text-destructive">Failed to load teams.</p>}

      {status === 'success' && (
        <div className="rounded-md border border-border/60 overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Leader</TableHead>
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
                  <TableCell className="text-foreground text-sm">{leaderLabel(row)}</TableCell>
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
                        <Link to={`/admin/teams/${row.id}/edit`}>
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
                    No teams found. Create your first team.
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
