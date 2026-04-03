'use client'

import { useParams, useRouter } from 'next/navigation'
import { useQuery, useMutation } from '@/hooks/use-api'
import { api } from '@/lib/api'
import { hasRole } from '@/lib/utils'
import { useAuth } from '@/lib/auth-context'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { ArrowLeft, Pencil } from 'lucide-react'
import Link from 'next/link'

function Field({ label, value }: { label: string; value?: string | null }) {
  if (!value) return null
  return (
    <div>
      <p className="text-xs text-foreground font-medium">{label}</p>
      <p className="text-sm">{value}</p>
    </div>
  )
}

export default function ViewKaizenPage() {
  const { id } = useParams<{ id: string }>()
  const router = useRouter()

  const { user: authUser } = useAuth() as any
  const canWrite  = authUser ? hasRole(authUser.roleCode, 'contributor') : false
  const canDelete = authUser ? hasRole(authUser.roleCode, 'manager') : false

  const { data, status } = useQuery(() => api.kaizen.get(Number(id)), [id])
  const { data: statusData }  = useQuery(() => api.lookups.statuses('kaizen_event'), [])
  const { data: areaData }    = useQuery(() => api.lookups.areas(), [])
  const { data: teamData }    = useQuery(() => api.lookups.teams(), [])
  const { data: userData }    = useQuery(() => api.lookups.users(), [])
  const { mutate: archive }   = useMutation(() => api.kaizen.archive(Number(id)))

  const row      = (data as any)?.data
  const statuses = (statusData as any)?.data ?? []
  const areas    = (areaData   as any)?.data ?? []
  const teams    = (teamData   as any)?.data ?? []
  const users    = (userData   as any)?.data ?? []

  const statusLabel   = statuses.find((s: any) => s.id === row?.statusId)?.label
  const areaName      = areas.find((a: any) => a.id === row?.areaId)?.name
  const teamName      = teams.find((t: any) => t.id === row?.teamId)?.name
  const assignedUser  = users.find((u: any) => u.id === row?.assignedTo)
  const assignedName  = assignedUser ? `${assignedUser.firstName} ${assignedUser.lastName}` : null

  if (status === 'loading' || status === 'idle') return <div className="text-foreground text-sm">Loading…</div>
  if (!row) return <div className="text-foreground text-sm">Event not found.</div>

  return (
    <div className="max-w-xl space-y-4">
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="icon" onClick={() => router.back()}>
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <h1 className="text-xl font-semibold flex-1">{row.title}</h1>
        {canWrite && (
          <Link href={`/kaizen/${id}/edit`}>
            <Button variant="outline" size="sm">
              <Pencil className="h-3 w-3 mr-1" /> Edit
            </Button>
          </Link>
        )}
      </div>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm">Event Details</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          {row.description && (
            <div>
              <p className="text-xs text-foreground font-medium mb-1">Description</p>
              <p>{row.description}</p>
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <Field label="Status"      value={statusLabel} />
            <Field label="Assigned To" value={assignedName} />
            <Field label="Area"        value={areaName} />
            <Field label="Team"        value={teamName} />
            <Field label="Start Date"  value={row.startDate ? String(row.startDate).slice(0, 10) : null} />
            <Field label="End Date"    value={row.endDate   ? String(row.endDate).slice(0, 10)   : null} />
            <div>
              <p className="text-xs text-foreground font-medium">Created</p>
              <p>{new Date(row.createdAt).toLocaleDateString()}</p>
            </div>
            <div>
              <p className="text-xs text-foreground font-medium">Updated</p>
              <p>{new Date(row.updatedAt).toLocaleDateString()}</p>
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="flex gap-2">
        {canDelete && (
          <Button
            variant="destructive"
            size="sm"
            onClick={async () => {
              await archive(null)
              router.push('/kaizen')
            }}
          >
            Archive
          </Button>
        )}
      </div>
    </div>
  )
}
