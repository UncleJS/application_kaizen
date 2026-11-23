import { useQuery, useMutation } from '@/hooks/use-api'
import { api, listAllItems, unwrapList, unwrapRecord} from '@/lib/api'
import { fmtDateTime, hasRole } from '@/lib/utils'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { ArrowLeft } from 'lucide-react'
import { ArchiveButton } from '@/components/shared/archive-button'
import { useAuth } from '@/lib/auth-context'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useRecordVersion } from '@/hooks/use-record-version'
import { StaleWriteBanner } from '@/components/shared/stale-write-banner'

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

function Section({ title, content }: { title: string; content?: string | null }) {
  if (!content) return null
  return (
    <Card>
      <CardHeader className="pb-2"><CardTitle className="text-sm">{title}</CardTitle></CardHeader>
      <CardContent>
        <p className="text-sm text-foreground whitespace-pre-wrap">{content}</p>
      </CardContent>
    </Card>
  )
}

export default function A3DetailPage() {
  const id = useParams().id
  const router = useNavigate()

  const auth    = useAuth()
  const authUser = auth.status === 'authenticated' ? auth.user : null
  const canWrite  = authUser ? hasRole(authUser.roleCode, 'contributor') : false
  const canArchive = authUser ? hasRole(authUser.roleCode, 'manager') : false
  // Approval is a MANAGER+ sign-off with its own endpoint.
  const canApprove = canArchive

  const { status, data, error, refetch } = useQuery(() => api.a3.get(Number(id)), [id])
  const { data: statusData }    = useQuery(() => api.lookups.statuses('a3'), [])
  const { data: usersData }     = useQuery(() => api.lookups.users(), [])
  const { data: itemsData }     = useQuery(() => listAllItems(), [])

  const version = useRecordVersion(unwrapRecord(data))
  const { mutate: setApproved, pending: approving, error: approveError } = useMutation(
    (approved: boolean) => approved
      ? api.a3.approve(Number(id), { expectedUpdatedAt: version.expected() })
      : api.a3.unapprove(Number(id), { expectedUpdatedAt: version.expected() }),
    { onError: version.onError },
  )

  async function onSetApproved(approved: boolean) {
    const result = await setApproved(approved)
    if (!result) return
    version.accept(result)
    await refetch()
  }

  if (status === 'loading' || status === 'idle') {
    return <div className="text-sm text-foreground">Loading…</div>
  }
  if (status === 'error') {
    return <div className="text-sm text-destructive">Error: {error}</div>
  }

  const a3: Record<string, unknown> = unwrapRecord(data) ?? {}
  const items: Record<string, unknown>[] = unwrapList(itemsData)

  const statMap   = buildLookupMap(unwrapList(statusData))
  const userMap   = buildUserMap  (unwrapList(usersData ))
  const linkedItem = items.find((i: Record<string, unknown>) => i.id === a3.itemId)

  return (
    <div className="space-y-5 max-w-3xl">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="sm" className="print:hidden" onClick={() => router(-1)}>
          <ArrowLeft className="h-4 w-4 mr-1" /> Back
        </Button>
        <h1 className="text-xl font-semibold flex-1 truncate">{String(a3.title ?? "")}</h1>
        <Badge variant="outline">{statMap[a3.statusId as number] ?? String(a3.statusId ?? '')}</Badge>
        <Button variant="outline" size="sm" className="print:hidden" onClick={() => window.print()}>
          Print / Save PDF
        </Button>
      </div>

      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-sm">Details</CardTitle></CardHeader>
        <CardContent className="pt-2 grid grid-cols-2 gap-x-8 gap-y-3 text-sm">
          <Row label="Owner"       value={userMap[a3.assignedTo as number]} />
          <Row label="Linked Item" value={linkedItem ? String(linkedItem.title ?? '') : undefined} />
          <Row label="Created"     value={fmtDateTime(String(a3.createdAt ?? ""))} />
          <Row label="Updated"     value={fmtDateTime(String(a3.updatedAt ?? ""))} />
          {a3.approvedBy != null && (
            <>
              <Row label="Approved by" value={userMap[a3.approvedBy as number] ?? `User #${String(a3.approvedBy)}`} />
              <Row label="Approved at" value={a3.approvedAt ? fmtDateTime(String(a3.approvedAt)) : undefined} />
            </>
          )}
        </CardContent>
      </Card>

      <Section title="Background"          content={a3.background as string | null | undefined} />
      <Section title="Current State"       content={a3.currentState as string | null | undefined} />
      <Section title="Goal / Target"       content={a3.goal as string | null | undefined} />
      <Section title="Root Cause Summary"  content={a3.rootCauseSummary as string | null | undefined} />
      <Section title="Countermeasures"     content={a3.countermeasures as string | null | undefined} />
      <Section title="Implementation Plan" content={a3.implementationPlan as string | null | undefined} />
      <Section title="Results"             content={a3.results as string | null | undefined} />
      <Section title="Follow-up"           content={a3.followUp as string | null | undefined} />

      <div className="print:hidden space-y-2">
        <StaleWriteBanner stale={version.stale} onReload={refetch} noun="A3 report" />
        {approveError && <p className="text-sm text-destructive">{approveError}</p>}
      </div>

      <div className="flex gap-2">
        {canApprove && a3.approvedBy == null && (
          <Button size="sm" className="print:hidden" onClick={() => onSetApproved(true)} disabled={approving || version.stale}>
            {approving ? 'Approving…' : 'Approve'}
          </Button>
        )}
        {canApprove && a3.approvedBy != null && (
          <Button size="sm" variant="outline" className="print:hidden" onClick={() => onSetApproved(false)} disabled={approving || version.stale}>
            {approving ? 'Saving…' : 'Unapprove'}
          </Button>
        )}
        {canWrite && (
          <Link to={`/a3/${id}/edit`} className="print:hidden">
            <Button variant="outline" size="sm">Edit</Button>
          </Link>
        )}
        {canArchive && (
          <ArchiveButton noun="A3 report" archive={() => api.a3.archive(Number(id))} onDone={() => router('/a3')} />
        )}
      </div>
    </div>
  )
}
