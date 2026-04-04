'use client'

import { useParams, useRouter } from 'next/navigation'
import Link from 'next/link'
import { useQuery } from '@/hooks/use-api'
import { api, unwrapList, unwrapRecord} from '@/lib/api'
import { fmtDateTime, hasRole } from '@/lib/utils'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { ArrowLeft } from 'lucide-react'
import { useAuth } from '@/lib/auth-context'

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

export default function RcaDetailPage() {
  const id = useParams<{ id: string }>()?.id
  const router = useRouter()

  const auth    = useAuth()
  const authUser = auth.status === 'authenticated' ? auth.user : null
  const canWrite  = authUser ? hasRole(authUser.roleCode, 'contributor') : false

  const { status, data, error } = useQuery(() => api.rca.get(Number(id)), [id])
  const { data: methodsData }   = useQuery(() => api.lookups.rcaMethods(), [])
  const { data: statusData }    = useQuery(() => api.lookups.statuses('rca'), [])
  const { data: usersData }     = useQuery(() => api.lookups.users(), [])
  const { data: catsData }      = useQuery(() => api.lookups.rcaCategories(), [])

  if (status === 'loading' || status === 'idle') {
    return <div className="text-sm text-foreground">Loading…</div>
  }
  if (status === 'error') {
    return <div className="text-sm text-destructive">Error: {error}</div>
  }

  const rca: Record<string, unknown> = unwrapRecord(data) ?? {}
  const whys: Record<string, unknown>[]     = (rca.whys as Record<string, unknown>[]) ?? []
  const contributors: Record<string, unknown>[] = (rca.contributors as Record<string, unknown>[]) ?? []

  const methodMap = buildLookupMap(unwrapList(methodsData))
  const statMap   = buildLookupMap(unwrapList(statusData ))
  const userMap   = buildUserMap  (unwrapList(usersData  ))
  const catMap    = buildLookupMap(unwrapList(catsData   ))

  return (
    <div className="space-y-5 max-w-3xl">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="sm" onClick={() => router.back()}>
          <ArrowLeft className="h-4 w-4 mr-1" /> Back
        </Button>
        <h1 className="text-xl font-semibold flex-1 truncate">
          {rca.name ? String(rca.name) : `RCA #${rca.id}`}
        </h1>
        <Badge variant="outline">{statMap[rca.statusId as number] ?? String(rca.statusId ?? '')}</Badge>
      </div>

      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-sm">Details</CardTitle></CardHeader>
        <CardContent className="pt-2 grid grid-cols-2 gap-x-8 gap-y-3 text-sm">
          <Row label="Name"        value={rca.name ? String(rca.name) : undefined} />
          <Row label="Method"      value={methodMap[rca.methodId as number]} />
          <Row label="Assigned To" value={userMap[rca.assignedTo as number]} />
          <Row label="Reviewed By" value={userMap[rca.reviewedBy as number]} />
          <Row label="Reviewed At" value={fmtDateTime(String(rca.reviewedAt ?? ""))} />
          <Row label="Created"     value={fmtDateTime(String(rca.createdAt ?? ""))} />
          <Row label="Updated"     value={fmtDateTime(String(rca.updatedAt ?? ""))} />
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
            <p className="text-sm text-foreground whitespace-pre-wrap">{String(rca.notes ?? "")}</p>
          </CardContent>
        </Card>
      )}

      {whys.length > 0 && (
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm">5 Whys</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            {whys.map((w: Record<string, unknown>, i: number) => (
              <div key={i} className="flex gap-3 text-sm">
                <span className="text-foreground w-12 shrink-0">Why {String(w.step ?? "")}</span>
                <div>
                  <p className="font-medium">{String(w.why ?? "")}</p>
                  {!!w.because && <p className="text-foreground text-xs">Because: {String(w.because ?? "")}</p>}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {contributors.length > 0 && (
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm">Contributing Factors</CardTitle></CardHeader>
          <CardContent className="space-y-1">
            {contributors.map((c: Record<string, unknown>, i: number) => (
              <div key={i} className="flex gap-3 text-sm items-start">
                <span className="text-foreground w-28 shrink-0 text-xs pt-0.5">{catMap[c.categoryId as number] ?? 'Unknown category'}</span>
                <div className="flex-1">
                  <p>{String(c.factor ?? "")}</p>
                </div>
                {!!c.isRootCause && <Badge variant="destructive" className="text-xs shrink-0">Root Cause</Badge>}
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <div className="flex gap-2">
        {canWrite && (
          <Link href={`/rca/${id}/edit`}>
            <Button variant="outline" size="sm">Edit</Button>
          </Link>
        )}
      </div>
    </div>
  )
}
