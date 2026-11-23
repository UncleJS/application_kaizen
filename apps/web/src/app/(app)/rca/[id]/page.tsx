import { useEffect, useState } from 'react'
import { useQuery, useMutation } from '@/hooks/use-api'
import { api, unwrapList, unwrapRecord } from '@/lib/api'
import { fmtDateTime, hasRole } from '@/lib/utils'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select'
import { ArrowLeft } from 'lucide-react'
import { ArchiveButton } from '@/components/shared/archive-button'
import { useAuth } from '@/lib/auth-context'
import { useRecordVersion } from '@/hooks/use-record-version'
import { StaleWriteBanner } from '@/components/shared/stale-write-banner'
import { Link, useNavigate, useParams } from 'react-router-dom'

function buildLookupMap(arr: Record<string, unknown>[]): Record<number, string> {
  const m: Record<number, string> = {}
  for (const x of arr ?? []) m[x.id as number] = String(x.label ?? x.name ?? String(x.id))
  return m
}

function buildUserMap(arr: Record<string, unknown>[]): Record<number, string> {
  const m: Record<number, string> = {}
  for (const x of arr ?? []) {
    m[x.id as number] = `${x.firstName ?? ''} ${x.lastName ?? x.email ?? ''}`.trim() || String(x.email ?? '')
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

type WhyDraft = { why: string; because: string }
type FactorDraft = { categoryId: string; factor: string; isRootCause: boolean }

export default function RcaDetailPage() {
  const id = useParams().id
  const router = useNavigate()
  const rcaId = Number(id)

  const auth = useAuth()
  const authUser = auth.status === 'authenticated' ? auth.user : null
  const canWrite = authUser ? hasRole(authUser.roleCode, 'contributor') : false
  const canArchive = authUser ? hasRole(authUser.roleCode, 'manager') : false

  const { status, data, error, refetch } = useQuery(() => api.rca.get(rcaId), [id])
  // The 5-Whys chain and the fishbone are part of the RCA's version.
  const version = useRecordVersion(data ? unwrapRecord(data) : undefined)
  const { data: methodsData } = useQuery(() => api.lookups.rcaMethods(), [])
  const { data: statusData } = useQuery(() => api.lookups.statuses('rca'), [])
  const { data: usersData } = useQuery(() => api.lookups.users(), [])
  const { data: catsData } = useQuery(() => api.lookups.rcaCategories(), [])

  const [whys, setWhys] = useState<WhyDraft[]>([])
  const [factors, setFactors] = useState<FactorDraft[]>([])
  const [whyError, setWhyError] = useState<string | null>(null)
  const [fishError, setFishError] = useState<string | null>(null)

  useEffect(() => {
    if (status !== 'success') return
    const rca = unwrapRecord(data)
    const rawWhys = (rca.whys as Record<string, unknown>[] | undefined) ?? []
    setWhys(rawWhys.map((w) => ({ why: String(w.why ?? ''), because: String(w.because ?? '') })))
    const rawFactors = (rca.contributors as Record<string, unknown>[] | undefined) ?? []
    setFactors(rawFactors.map((c) => ({
      categoryId: String(c.categoryId ?? ''),
      factor: String(c.factor ?? ''),
      isRootCause: Boolean(c.isRootCause),
    })))
  }, [status, data])

  const { mutate: saveWhys, pending: savingWhys, error: saveWhyErr } = useMutation(
    (body: { whys: { why: string; because?: string }[] }) => api.rca.setWhys(rcaId, version.withVersion(body)),
    { onError: version.onError },
  )
  const { mutate: saveFactors, pending: savingFactors, error: saveFishErr } = useMutation(
    (body: { contributors: { categoryId: number; factor: string; isRootCause?: boolean }[] }) =>
      api.rca.setContributors(rcaId, version.withVersion(body)),
    { onError: version.onError },
  )

  const categories = unwrapList(catsData)

  async function onSaveWhys() {
    const cleaned = whys
      .map((w) => ({ why: w.why.trim(), because: w.because.trim() }))
      .filter((w) => w.why || w.because)
    if (cleaned.length > 5) {
      setWhyError('At most 5 whys.')
      return
    }
    if (cleaned.some((w) => w.why.length < 3)) {
      setWhyError('Each why must be at least 3 characters.')
      return
    }
    setWhyError(null)
    const result = await saveWhys({
      whys: cleaned.map((w) => ({ why: w.why, ...(w.because ? { because: w.because } : {}) })),
    })
    if (result) {
      version.accept(result)
      await refetch()
    }
  }

  async function onSaveFactors() {
    const cleaned = factors.filter((f) => f.factor.trim() || f.categoryId)
    if (cleaned.some((f) => !f.categoryId || f.factor.trim().length < 3)) {
      setFishError('Each factor needs a category and at least 3 characters.')
      return
    }
    setFishError(null)
    const result = await saveFactors({
      contributors: cleaned.map((f) => ({
        categoryId: Number(f.categoryId),
        factor: f.factor.trim(),
        isRootCause: f.isRootCause,
      })),
    })
    if (result) {
      version.accept(result)
      await refetch()
    }
  }

  if (status === 'loading' || status === 'idle') {
    return <div className="text-sm text-foreground">Loading…</div>
  }
  if (status === 'error') {
    return <div className="text-sm text-destructive">Error: {error}</div>
  }

  const rca: Record<string, unknown> = unwrapRecord(data) ?? {}
  const savedWhys: Record<string, unknown>[] = (rca.whys as Record<string, unknown>[]) ?? []
  const savedFactors: Record<string, unknown>[] = (rca.contributors as Record<string, unknown>[]) ?? []

  const methodMap = buildLookupMap(unwrapList(methodsData))
  const statMap = buildLookupMap(unwrapList(statusData))
  const userMap = buildUserMap(unwrapList(usersData))
  const catMap = buildLookupMap(categories)

  return (
    <div className="space-y-5 max-w-3xl">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="sm" onClick={() => router(-1)}>
          <ArrowLeft className="h-4 w-4 mr-1" /> Back
        </Button>
        <h1 className="text-xl font-semibold flex-1 truncate">
          {rca.name ? String(rca.name) : `RCA #${rca.id}`}
        </h1>
        <Badge variant="outline">{statMap[rca.statusId as number] ?? String(rca.statusId ?? '')}</Badge>
      </div>

      <StaleWriteBanner stale={version.stale} onReload={refetch} noun="RCA" />

      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-sm">Details</CardTitle></CardHeader>
        <CardContent className="pt-2 grid grid-cols-2 gap-x-8 gap-y-3 text-sm">
          <Row label="Name" value={rca.name ? String(rca.name) : undefined} />
          <Row label="Method" value={methodMap[rca.methodId as number]} />
          <Row label="Assigned To" value={userMap[rca.assignedTo as number]} />
          <Row label="Reviewed By" value={userMap[rca.reviewedBy as number]} />
          <Row label="Reviewed At" value={fmtDateTime(String(rca.reviewedAt ?? ''))} />
          <Row label="Created" value={fmtDateTime(String(rca.createdAt ?? ''))} />
          <Row label="Updated" value={fmtDateTime(String(rca.updatedAt ?? ''))} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-sm">Problem Statement</CardTitle></CardHeader>
        <CardContent>
          <p className="text-sm text-foreground whitespace-pre-wrap">{String(rca.problemStatement ?? '—')}</p>
        </CardContent>
      </Card>

      {!!rca.notes && (
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm">Notes</CardTitle></CardHeader>
          <CardContent>
            <p className="text-sm text-foreground whitespace-pre-wrap">{String(rca.notes ?? '')}</p>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-sm">5 Whys</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          {canWrite ? (
            <>
              {whys.map((w, i) => (
                <div key={i} className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-2 items-end">
                  <div className="space-y-1">
                    <Label htmlFor={`rca-why-${i}`}>Why {i + 1}</Label>
                    <Input
                      id={`rca-why-${i}`}
                      value={w.why}
                      onChange={(e) => setWhys((prev) => prev.map((row, idx) => idx === i ? { ...row, why: e.target.value } : row))}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor={`rca-because-${i}`}>Because</Label>
                    <Input
                      id={`rca-because-${i}`}
                      value={w.because}
                      onChange={(e) => setWhys((prev) => prev.map((row, idx) => idx === i ? { ...row, because: e.target.value } : row))}
                    />
                  </div>
                  <Button type="button" variant="ghost" size="sm" onClick={() => setWhys((prev) => prev.filter((_, idx) => idx !== i))}>
                    Remove
                  </Button>
                </div>
              ))}
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={whys.length >= 5}
                  onClick={() => setWhys((prev) => prev.length >= 5 ? prev : [...prev, { why: '', because: '' }])}
                >
                  Add why
                </Button>
                <Button type="button" size="sm" disabled={savingWhys} onClick={onSaveWhys}>
                  {savingWhys ? 'Saving…' : 'Save whys'}
                </Button>
              </div>
              {(whyError || saveWhyErr) && (
                <p className="text-sm text-destructive">{whyError || saveWhyErr}</p>
              )}
            </>
          ) : savedWhys.length === 0 ? (
            <p className="text-sm text-foreground">No whys recorded.</p>
          ) : (
            savedWhys.map((w, i) => (
              <div key={i} className="flex gap-3 text-sm">
                <span className="text-foreground w-12 shrink-0">Why {String(w.step ?? i + 1)}</span>
                <div>
                  <p className="font-medium">{String(w.why ?? '')}</p>
                  {!!w.because && <p className="text-foreground text-xs">Because: {String(w.because ?? '')}</p>}
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-sm">Fishbone</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          {canWrite ? (
            <>
              {factors.map((f, i) => (
                <div key={i} className="grid grid-cols-1 sm:grid-cols-[180px_1fr_auto_auto] gap-2 items-end">
                  <div className="space-y-1">
                    <Label htmlFor={`rca-factor-cat-${i}`}>Category</Label>
                    <Select
                      value={f.categoryId || undefined}
                      onValueChange={(v) => setFactors((prev) => prev.map((row, idx) => idx === i ? { ...row, categoryId: v } : row))}
                    >
                      <SelectTrigger id={`rca-factor-cat-${i}`}><SelectValue placeholder="Category…" /></SelectTrigger>
                      <SelectContent>
                        {categories.map((c) => (
                          <SelectItem key={String(c.id ?? '')} value={String(c.id)}>{String(c.label ?? '')}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor={`rca-factor-${i}`}>Factor</Label>
                    <Input
                      id={`rca-factor-${i}`}
                      value={f.factor}
                      onChange={(e) => setFactors((prev) => prev.map((row, idx) => idx === i ? { ...row, factor: e.target.value } : row))}
                    />
                  </div>
                  <label className="flex items-center gap-2 text-sm pb-2">
                    <input
                      type="checkbox"
                      checked={f.isRootCause}
                      onChange={(e) => setFactors((prev) => prev.map((row, idx) => idx === i ? { ...row, isRootCause: e.target.checked } : row))}
                    />
                    Root cause
                  </label>
                  <Button type="button" variant="ghost" size="sm" onClick={() => setFactors((prev) => prev.filter((_, idx) => idx !== i))}>
                    Remove
                  </Button>
                </div>
              ))}
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setFactors((prev) => [...prev, { categoryId: '', factor: '', isRootCause: false }])}
                >
                  Add factor
                </Button>
                <Button type="button" size="sm" disabled={savingFactors} onClick={onSaveFactors}>
                  {savingFactors ? 'Saving…' : 'Save fishbone'}
                </Button>
              </div>
              {(fishError || saveFishErr) && (
                <p className="text-sm text-destructive">{fishError || saveFishErr}</p>
              )}
            </>
          ) : savedFactors.length === 0 ? (
            <p className="text-sm text-foreground">No contributing factors.</p>
          ) : (
            savedFactors.map((c, i) => (
              <div key={i} className="flex gap-3 text-sm items-start">
                <span className="text-foreground w-28 shrink-0 text-xs pt-0.5">{catMap[c.categoryId as number] ?? 'Unknown category'}</span>
                <div className="flex-1"><p>{String(c.factor ?? '')}</p></div>
                {!!c.isRootCause && <Badge variant="destructive" className="text-xs shrink-0">Root Cause</Badge>}
              </div>
            ))
          )}
        </CardContent>
      </Card>

      <div className="flex gap-2">
        {canWrite && (
          <Link to={`/rca/${id}/edit`}>
            <Button variant="outline" size="sm">Edit</Button>
          </Link>
        )}
        {canArchive && (
          <ArchiveButton noun="RCA" archive={() => api.rca.archive(Number(id))} onDone={() => router('/rca')} />
        )}
      </div>
    </div>
  )
}
