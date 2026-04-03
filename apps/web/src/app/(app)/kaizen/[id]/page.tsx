'use client'

import { useParams, useRouter } from 'next/navigation'
import { useQuery, useMutation } from '@/hooks/use-api'
import { api, unwrapList, unwrapRecord} from '@/lib/api'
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
  const id = useParams<{ id: string }>()?.id
  const router = useRouter()

  const auth = useAuth()
  const authUser = auth.status === 'authenticated' ? auth.user : null
  const canDelete = authUser ? hasRole(authUser.roleCode, 'admin') : false
  const canWrite  = authUser ? hasRole(authUser.roleCode, 'contributor') : false

  const { data, status } = useQuery(() => api.kaizen.get(Number(id)), [id])
  const { data: statusData }  = useQuery(() => api.lookups.statuses('kaizen_event'), [])
  const { data: areaData }    = useQuery(() => api.lookups.areas(), [])
  const { data: teamData }    = useQuery(() => api.lookups.teams(), [])
  const { data: userData }    = useQuery(() => api.lookups.users(), [])
  const { mutate: archive }   = useMutation(() => api.kaizen.archive(Number(id)))

  const row      = unwrapRecord(data)
  const statuses = unwrapList(statusData)
  const areas    = unwrapList(areaData  )
  const teams    = unwrapList(teamData  )
  const users    = unwrapList(userData  )

  const statusLabel   = String(statuses.find((s: Record<string, unknown>) => s.id === row?.statusId)?.label ?? '') || null
  const areaName      = String(areas.find((a: Record<string, unknown>) => a.id === row?.areaId)?.name ?? '') || null
  const teamName      = String(teams.find((t: Record<string, unknown>) => t.id === row?.teamId)?.name ?? '') || null
  const assignedUser  = users.find((u: Record<string, unknown>) => u.id === row?.assignedTo)
  const assignedName  = assignedUser ? `${assignedUser.firstName ?? ''} ${assignedUser.lastName ?? ''}`.trim() || null : null

  if (status === 'loading' || status === 'idle') return <div className="text-foreground text-sm">Loading…</div>
  if (!row) return <div className="text-foreground text-sm">Event not found.</div>

  return (
    <div className="max-w-xl space-y-4">
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="icon" onClick={() => router.back()}>
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <h1 className="text-xl font-semibold flex-1">{String(row.title ?? "")}</h1>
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
          {!!row.description && (
            <div>
              <p className="text-xs text-foreground font-medium mb-1">Description</p>
              <p>{String(row.description ?? "")}</p>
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
              <p>{new Date(row.createdAt as string).toLocaleDateString()}</p>
            </div>
            <div>
              <p className="text-xs text-foreground font-medium">Updated</p>
              <p>{new Date(row.updatedAt as string).toLocaleDateString()}</p>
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
