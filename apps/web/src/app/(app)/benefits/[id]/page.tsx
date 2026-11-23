import { useQuery, useMutation } from '@/hooks/use-api'
import { api, listAllItems, unwrapList, unwrapRecord } from '@/lib/api'
import { fmtDate, fmtDateTime, hasRole } from '@/lib/utils'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { ArrowLeft } from 'lucide-react'
import { useAuth } from '@/lib/auth-context'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useRecordVersion } from '@/hooks/use-record-version'
import { StaleWriteBanner } from '@/components/shared/stale-write-banner'

function buildMap(arr: Record<string, unknown>[]): Record<number, string> {
  const m: Record<number, string> = {}
  for (const x of arr ?? []) m[Number(x.id)] = String(x.label ?? x.name ?? x.title ?? x.id)
  return m
}

function buildUserMap(arr: Record<string, unknown>[]): Record<number, string> {
  const m: Record<number, string> = {}
  for (const x of arr ?? []) {
    m[Number(x.id)] = `${x.firstName ?? ''} ${x.lastName ?? ''}`.trim() || String(x.email ?? x.id)
  }
  return m
}

function Row({ label, value }: { label: string; value?: string | null }) {
  return (
    <div>
      <p className="text-xs text-foreground">{label}</p>
      <p className="font-medium">{value || '—'}</p>
    </div>
  )
}

export default function BenefitDetailPage() {
  const id = useParams().id
  const router = useNavigate()
  const benefitId = Number(id)

  const auth = useAuth()
  const authUser = auth.status === 'authenticated' ? auth.user : null
  const canWrite = authUser ? hasRole(authUser.roleCode, 'contributor') : false
  const canArchive = authUser ? hasRole(authUser.roleCode, 'manager') : false

  const { status, data, error, refetch } = useQuery(() => api.benefits.get(benefitId), [id])
  const { data: itemsData } = useQuery(() => listAllItems(), [])
  const { data: typesData } = useQuery(() => api.lookups.benefitTypes(), [])
  const { data: usersData } = useQuery(() => api.lookups.users(), [])

  const version = useRecordVersion(unwrapRecord(data))
  const { mutate: setVerified, pending: verifying, error: verifyError } = useMutation(
    (verified: boolean) => verified
      ? api.benefits.verify(benefitId, { expectedUpdatedAt: version.expected() })
      : api.benefits.unverify(benefitId, { expectedUpdatedAt: version.expected() }),
    { onError: version.onError },
  )
  const { mutate: archive, pending: archiving, error: archiveError } = useMutation(
    (_ignored?: unknown) => api.benefits.archive(benefitId),
  )

  if (status === 'loading' || status === 'idle') {
    return <div className="text-sm text-foreground">Loading…</div>
  }
  if (status === 'error') {
    return <div className="text-sm text-destructive">Error: {error}</div>
  }

  const row = unwrapRecord(data) ?? {}
  const itemMap = buildMap(unwrapList(itemsData))
  const typeMap = buildMap(unwrapList(typesData))
  const userMap = buildUserMap(unwrapList(usersData))
  // Verifying is a MANAGER+ sign-off with its own endpoint.
  const canVerify = authUser ? hasRole(authUser.roleCode, 'manager') : false

  async function onSetVerified(verified: boolean) {
    const result = await setVerified(verified)
    if (!result) return
    version.accept(result)
    await refetch()
  }

  async function onArchive() {
    const result = await archive(undefined)
    if (result) router('/benefits')
  }

  return (
    <div className="space-y-5 max-w-3xl">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="sm" onClick={() => router(-1)}>
          <ArrowLeft className="h-4 w-4 mr-1" /> Back
        </Button>
        <h1 className="text-xl font-semibold flex-1 truncate">
          {typeMap[Number(row.benefitTypeId ?? 0)] || `Benefit #${String(row.id ?? id)}`}
        </h1>
        <Badge variant="outline">{row.verifiedBy ? 'Verified' : 'Open'}</Badge>
      </div>

      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-sm">Measurement</CardTitle></CardHeader>
        <CardContent className="pt-2 grid grid-cols-2 gap-x-8 gap-y-3 text-sm">
          <Row label="Item" value={itemMap[Number(row.itemId ?? 0)]} />
          <Row label="Type" value={typeMap[Number(row.benefitTypeId ?? 0)]} />
          <Row label="Assigned" value={userMap[Number(row.assignedTo ?? 0)]} />
          <Row label="Unit" value={row.unit ? String(row.unit) : undefined} />
          <Row label="Baseline" value={row.baselineValue != null ? String(row.baselineValue) : undefined} />
          <Row label="Target" value={row.targetValue != null ? String(row.targetValue) : undefined} />
          <Row label="Actual" value={row.actualValue != null ? String(row.actualValue) : undefined} />
          <Row label="Measured" value={row.measurementDate ? fmtDate(String(row.measurementDate)) : undefined} />
          <Row label="Verified by" value={row.verifiedBy ? userMap[Number(row.verifiedBy)] : undefined} />
          <Row label="Verified at" value={row.verifiedAt ? fmtDateTime(String(row.verifiedAt)) : undefined} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-sm">Actual vs target</CardTitle></CardHeader>
        <CardContent className="text-sm">
          <p>
            Actual <span className="font-medium">{row.actualValue != null ? String(row.actualValue) : '—'}</span>
            {' '}vs target <span className="font-medium">{row.targetValue != null ? String(row.targetValue) : '—'}</span>
            {row.unit ? <span className="text-foreground"> {String(row.unit)}</span> : null}
          </p>
          {!!row.description && (
            <p className="mt-2 text-foreground whitespace-pre-wrap">{String(row.description)}</p>
          )}
          {row.itemId != null && (
            <p className="mt-2">
              <Link to={`/items/${row.itemId}`} className="text-primary hover:underline text-xs">View item</Link>
            </p>
          )}
        </CardContent>
      </Card>

      <StaleWriteBanner stale={version.stale} onReload={refetch} noun="benefit" />

      {(verifyError || archiveError) && (
        <p className="text-sm text-destructive">{verifyError || archiveError}</p>
      )}

      <div className="flex gap-2">
        {canWrite && (
          <Link to={`/benefits/${id}/edit`}>
            <Button size="sm" variant="outline">Edit</Button>
          </Link>
        )}
        {canVerify && !row.verifiedBy && (
          <Button size="sm" onClick={() => onSetVerified(true)} disabled={verifying || version.stale}>
            {verifying ? 'Verifying…' : 'Verify'}
          </Button>
        )}
        {canVerify && !!row.verifiedBy && (
          <Button size="sm" variant="outline" onClick={() => onSetVerified(false)} disabled={verifying || version.stale}>
            {verifying ? 'Saving…' : 'Unverify'}
          </Button>
        )}
        {canArchive && (
          <Button size="sm" variant="outline" onClick={onArchive} disabled={archiving}>
            {archiving ? 'Archiving…' : 'Archive'}
          </Button>
        )}
      </div>
    </div>
  )
}
