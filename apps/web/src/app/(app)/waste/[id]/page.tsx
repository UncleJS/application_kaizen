import { useQuery } from '@/hooks/use-api'
import { api, listAllItems, unwrapList, unwrapRecord} from '@/lib/api'
import { fmtDateTime, hasRole } from '@/lib/utils'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { ArrowLeft } from 'lucide-react'
import { ArchiveButton } from '@/components/shared/archive-button'
import { useAuth } from '@/lib/auth-context'
import { Link, useNavigate, useParams } from 'react-router-dom'

function buildLookupMap(arr: Record<string, unknown>[]): Record<number, string> {
  const m: Record<number, string> = {}
  for (const x of arr ?? []) m[x.id as number] = String(x.label ?? x.name ?? String(x.id))
  return m
}

function buildUserMap(arr: Record<string, unknown>[]): Record<number, string> {
  const m: Record<number, string> = {}
  for (const x of arr ?? []) {
    m[x.id as number] = `${x.firstName ?? ''} ${x.lastName ?? x.email ?? ''}`.trim() || String(x.email ?? "")
  }
  return m
}

function Row({ label, value }: { label: string; value?: string | null }) {
  return (
    <div>
      <p className="text-xs text-foreground">{label}</p>
      <p className="font-medium">{value ?? '—'}</p>
    </div>
  )
}

export default function WasteDetailPage() {
  const id = useParams().id
  const router = useNavigate()

  const auth    = useAuth()
  const authUser = auth.status === 'authenticated' ? auth.user : null
  const canWrite  = authUser ? hasRole(authUser.roleCode, 'contributor') : false
  const canArchive = authUser ? hasRole(authUser.roleCode, 'manager') : false

  const { status, data, error }   = useQuery(() => api.waste.get(Number(id)), [id])
  const { data: wasteTypesData }  = useQuery(() => api.lookups.wasteTypes(), [])
  const { data: statusData }      = useQuery(() => api.lookups.statuses('item'), [])
  const { data: usersData }       = useQuery(() => api.lookups.users(), [])
  const { data: itemsData }       = useQuery(() => listAllItems(), [])
  const { data: areasData }       = useQuery(() => api.lookups.areas(), [])

  if (status === 'loading' || status === 'idle') {
    return <div className="text-sm text-foreground">Loading…</div>
  }
  if (status === 'error') {
    return <div className="text-sm text-destructive">Error: {error}</div>
  }

  const obs: Record<string, unknown> = unwrapRecord(data) ?? {}
  const items: Record<string, unknown>[] = unwrapList(itemsData)

  const wasteTypeMap = buildLookupMap(unwrapList(wasteTypesData))
  const statMap      = buildLookupMap(unwrapList(statusData    ))
  const userMap      = buildUserMap  (unwrapList(usersData     ))
  const areaMap      = buildLookupMap(unwrapList(areasData     ))

  const linkedItem = items.find((i: Record<string, unknown>) => i.id === obs.linkedItemId)

  return (
    <div className="space-y-5 max-w-3xl">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="sm" onClick={() => router(-1)}>
          <ArrowLeft className="h-4 w-4 mr-1" /> Back
        </Button>
        <h1 className="text-xl font-semibold flex-1 truncate">
          {obs.title ? String(obs.title) : `${wasteTypeMap[obs.wasteTypeId as number] ?? 'Waste'} observation`}
        </h1>
        <Badge variant="outline">{statMap[obs.statusId as number] ?? String(obs.statusId ?? '')}</Badge>
      </div>

      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-sm">Details</CardTitle></CardHeader>
        <CardContent className="pt-2 grid grid-cols-2 gap-x-8 gap-y-3 text-sm">
          <Row label="Waste Type"   value={wasteTypeMap[obs.wasteTypeId as number]} />
          <Row label="Assigned To"  value={userMap[obs.assignedTo as number]} />
          <Row label="Status"       value={statMap[obs.statusId as number]} />
          <Row label="Area"         value={obs.areaId ? (areaMap[obs.areaId as number] ?? `Area #${String(obs.areaId)}`) : undefined} />
          <Row label="Observed At"  value={fmtDateTime(String(obs.observedAt ?? ""))} />
          <Row label="Linked Item"  value={linkedItem ? String(linkedItem.title ?? '') : undefined} />
          <Row label="Created"      value={fmtDateTime(String(obs.createdAt ?? ""))} />
          <Row label="Updated"      value={fmtDateTime(String(obs.updatedAt ?? ""))} />
        </CardContent>
      </Card>

      {!!obs.description && (
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm">Description</CardTitle></CardHeader>
          <CardContent>
            <p className="text-sm text-foreground whitespace-pre-wrap">{String(obs.description ?? "")}</p>
          </CardContent>
        </Card>
      )}

      <div className="flex gap-2">
        {canWrite && (
          <Link to={`/waste/${id}/edit`}>
            <Button variant="outline" size="sm">Edit</Button>
          </Link>
        )}
        {canArchive && (
          <ArchiveButton noun="waste observation" archive={() => api.waste.archive(Number(id))} onDone={() => router('/waste')} />
        )}
      </div>
    </div>
  )
}
