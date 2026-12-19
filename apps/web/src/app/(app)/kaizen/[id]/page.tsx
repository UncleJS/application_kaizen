import { useState } from 'react'
import { useQuery, useMutation } from '@/hooks/use-api'
import { api, listAllItems, unwrapList, unwrapRecord} from '@/lib/api'
import { hasRole, fmtDate, fmtDateTime } from '@/lib/utils'
import { useAuth } from '@/lib/auth-context'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select'
import { ArrowLeft, Pencil } from 'lucide-react'
import { Link, useNavigate, useParams } from 'react-router-dom'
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
  const id = useParams().id
  const router = useNavigate()

  const auth = useAuth()
  const authUser = auth.status === 'authenticated' ? auth.user : null
  // The API lets a manager or above archive this record.
  const canDelete = authUser ? hasRole(authUser.roleCode, 'manager') : false
  const canWrite  = authUser ? hasRole(authUser.roleCode, 'contributor') : false

  const { data, status, error, refetch } = useQuery(() => api.kaizen.get(Number(id)), [id])
  const { data: statusData }  = useQuery(() => api.lookups.statuses('kaizen_event'), [])
  const { data: areaData }    = useQuery(() => api.lookups.areas(), [])
  const { data: teamData }    = useQuery(() => api.lookups.teams(), [])
  const { data: userData }    = useQuery(() => api.lookups.users(), [])
  const { data: itemsData }   = useQuery(() => listAllItems(), [])
  const { mutate: archive }   = useMutation(() => api.kaizen.archive(Number(id)))
  const { mutate: linkItems, pending: linking, error: linkError } = useMutation(
    (itemId: number) => api.kaizen.linkItems(Number(id), [itemId]),
  )
  const { mutate: unlinkItem, pending: unlinking, error: unlinkError } = useMutation(
    (itemId: number) => api.kaizen.unlinkItem(Number(id), itemId),
  )
  const [pick, setPick] = useState('')

  const row = status === 'success' ? unwrapRecord(data) : undefined
  const statuses = statusData ? unwrapList(statusData) : []
  const areas = areaData ? unwrapList(areaData) : []
  const teams = teamData ? unwrapList(teamData) : []
  const users = userData ? unwrapList(userData) : []
  const items = itemsData ? unwrapList(itemsData) : []
  const linkedItems = (row?.linkedItems as Record<string, unknown>[] | undefined) ?? []
  const linkedIds = new Set(linkedItems.map((l) => Number(l.itemId)))

  const statusLabel   = String(statuses.find((s: Record<string, unknown>) => s.id === row?.statusId)?.label ?? '') || null
  const areaName      = String(areas.find((a: Record<string, unknown>) => a.id === row?.areaId)?.name ?? '') || null
  const teamName      = String(teams.find((t: Record<string, unknown>) => t.id === row?.teamId)?.name ?? '') || null
  const assignedUser  = users.find((u: Record<string, unknown>) => u.id === row?.assignedTo)
  const assignedName  = assignedUser ? `${assignedUser.firstName ?? ''} ${assignedUser.lastName ?? ''}`.trim() || null : null

  if (status === 'loading' || status === 'idle') return <div className="text-foreground text-sm">Loading…</div>
  if (status === 'error') return <div className="text-sm text-destructive">{error ?? 'Failed to load.'}</div>
  if (!row || Object.keys(row).length === 0) return <div className="text-foreground text-sm">Event not found.</div>

  async function onLink() {
    const itemId = Number(pick)
    if (!itemId) return
    const result = await linkItems(itemId)
    if (result) {
      setPick('')
      await refetch()
    }
  }

  async function onUnlink(itemId: number) {
    const result = await unlinkItem(itemId)
    if (result) await refetch()
  }

  return (
    <div className="max-w-xl space-y-4">
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="icon" onClick={() => router(-1)}>
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <h1 className="text-xl font-semibold flex-1">{String(row.title ?? "")}</h1>
        {canWrite && (
          <Link to={`/kaizen/${id}/edit`}>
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
            <Field label="Start Date"  value={row.startDate ? fmtDate(row.startDate as string) : null} />
            <Field label="End Date"    value={row.endDate   ? fmtDate(row.endDate   as string) : null} />
            <div>
              <p className="text-xs text-foreground font-medium">Created</p>
              <p>{fmtDateTime(row.createdAt as string)}</p>
            </div>
            <div>
              <p className="text-xs text-foreground font-medium">Updated</p>
              <p>{fmtDateTime(row.updatedAt as string)}</p>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm">Linked items</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          {linkedItems.length === 0 && (
            <p className="text-foreground text-xs">No items linked.</p>
          )}
          {linkedItems.map((link) => {
            const itemId = Number(link.itemId)
            const item = items.find((i) => Number(i.id) === itemId)
            return (
              <div key={itemId} className="flex items-center justify-between gap-2">
                <Link to={`/items/${itemId}`} className="hover:text-primary">
                  {item ? String(item.title ?? `Item #${itemId}`) : `Item #${itemId}`}
                </Link>
                {canWrite && (
                  <Button type="button" variant="ghost" size="sm" disabled={unlinking} onClick={() => onUnlink(itemId)}>
                    Unlink
                  </Button>
                )}
              </div>
            )
          })}
          {canWrite && (
            <div className="flex gap-2 items-center">
              <Select value={pick || undefined} onValueChange={setPick}>
                <SelectTrigger className="flex-1"><SelectValue placeholder="Select item…" /></SelectTrigger>
                <SelectContent>
                  {items.filter((i) => !linkedIds.has(Number(i.id))).map((item) => (
                    <SelectItem key={String(item.id ?? '')} value={String(item.id)}>
                      {String(item.title ?? `Item #${String(item.id ?? '')}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button type="button" size="sm" disabled={!pick || linking} onClick={onLink}>
                {linking ? 'Linking…' : 'Link'}
              </Button>
            </div>
          )}
          {(linkError || unlinkError) && (
            <p className="text-sm text-destructive">{linkError || unlinkError}</p>
          )}
        </CardContent>
      </Card>

      <div className="flex gap-2">
        {canDelete && (
          <Button
            variant="destructive"
            size="sm"
            onClick={async () => {
              if (!confirm('Archive this kaizen event?')) return
              const result = await archive(null)
              if (result) router('/kaizen')
            }}
          >
            Archive
          </Button>
        )}
      </div>
    </div>
  )
}
