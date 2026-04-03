'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { useQuery } from '@/hooks/use-api'
import { useAuth } from '@/lib/auth-context'
import { api, unwrapList, type ApiList } from '@/lib/api'
import { PageHeader } from '@/components/shared/page-header'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import {
  Table, TableHeader, TableBody, TableRow, TableHead, TableCell,
} from '@/components/ui/table'
import { PlusCircle, Pencil, UserX } from 'lucide-react'

const ROLE_COLORS: Record<string, string> = {
  super_admin: 'bg-purple-600/20 text-purple-300 border-purple-600/40',
  admin:       'bg-blue-600/20 text-blue-300 border-blue-600/40',
  manager:     'bg-amber-600/20 text-amber-300 border-amber-600/40',
  contributor: 'bg-green-600/20 text-green-300 border-green-600/40',
  viewer:      'bg-zinc-600/20 text-white border-zinc-600/40',
}

export default function AdminUsersPage() {
  const auth = useAuth()
  const authUser = auth.status === 'authenticated' ? auth.user : null
  const [removing, setRemoving] = useState<number | null>(null)
  const isSuperAdmin = authUser?.isSuperAdmin === true

  const { status, data, refetch } = useQuery(() => api.users.list(), [])
  const rows: Record<string, unknown>[] = unwrapList(data)

  // For super-admins: fetch tenant memberships for every user in the list
  const [userTenants, setUserTenants] = useState<Record<number, Record<string, unknown>[]>>({})

  useEffect(() => {
    if (!isSuperAdmin || rows.length === 0) return
    Promise.all(
      rows.map((row: Record<string, unknown>) =>
        api.users.tenants(Number(row.id))
          .then((res: ApiList) => ({ id: row.id, tenants: res?.data ?? [] }))
          .catch(() => ({ id: row.id, tenants: [] }))
      )
    ).then((results) => {
      const map: Record<number, Record<string, unknown>[]> = {}
      for (const r of results) map[r.id as number] = r.tenants
      setUserTenants(map)
    })
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isSuperAdmin, rows.length, status])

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

  const colSpan = isSuperAdmin ? 6 : 5

  return (
    <div className="space-y-6">
      <PageHeader
        title="Users"
        description="Manage team members and their roles in this workspace"
        action={
          <Link href="/admin/users/new">
            <Button size="sm" className="gap-1.5">
              <PlusCircle className="h-4 w-4" />
              Add User
            </Button>
          </Link>
        }
      />

      {status === 'loading' && (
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
                <TableHead>Role</TableHead>
                {isSuperAdmin && <TableHead>Tenants</TableHead>}
                <TableHead>Status</TableHead>
                <TableHead className="w-24 text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row: Record<string, unknown>) => (
                <TableRow key={String(row.id ?? "")}>
                  <TableCell className="font-medium">
                    {String(row.firstName ?? "")} {String(row.lastName ?? "")}
                  </TableCell>
                  <TableCell className="text-foreground text-sm">{String(row.email ?? "")}</TableCell>
                  <TableCell>
                    <span className={`inline-block text-[11px] font-semibold px-1.5 py-0.5 rounded border leading-none ${ROLE_COLORS[row.roleCode as string] ?? ROLE_COLORS.viewer}`}>
                      {String(row.roleCode ?? '').replace('_', ' ')}
                    </span>
                  </TableCell>
                  {isSuperAdmin && (
                    <TableCell>
                      <div className="flex flex-wrap gap-1">
                        {(userTenants[row.id as number] ?? []).length === 0
                          ? <span className="text-xs text-foreground">—</span>
                          : (userTenants[row.id as number] ?? []).map((t: Record<string, unknown>) => (
                              <span
                                key={String(t.tenantId ?? "")}
                                className="inline-block text-[11px] px-1.5 py-0.5 rounded border border-border/60 bg-muted/40 text-foreground leading-none"
                                title={String(t.roleLabel ?? '')}
                              >
                                {String(t.tenantName ?? "")}
                              </span>
                            ))
                        }
                      </div>
                    </TableCell>
                  )}
                  <TableCell>
                    <Badge variant={row.memberIsActive ? 'outline' : 'secondary'} className="text-xs">
                      {row.memberIsActive ? 'Active' : 'Inactive'}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex items-center justify-end gap-1">
                      <Link href={`/admin/users/${row.id}/edit`}>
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
                  <TableCell colSpan={colSpan} className="text-center py-12 text-foreground text-sm">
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
