'use client'

import { useParams, useRouter } from 'next/navigation'
import Link from 'next/link'
import { useQuery } from '@/hooks/use-api'
import { api } from '@/lib/api'
import { fmtDateTime, hasRole } from '@/lib/utils'
import { useAuth } from '@/lib/auth-context'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { ArrowLeft } from 'lucide-react'

function buildLookupMap(arr: any[]): Record<number, string> {
  const m: Record<number, string> = {}
  for (const x of arr ?? []) m[x.id] = x.label ?? x.name ?? String(x.id)
  return m
}

function buildUserMap(arr: any[]): Record<number, string> {
  const m: Record<number, string> = {}
  for (const x of arr ?? []) {
    m[x.id] = `${x.firstName ?? ''} ${x.lastName ?? x.email ?? ''}`.trim() || x.email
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
  const { id } = useParams<{ id: string }>()
  const router = useRouter()

  const { status: authStatus, user: authUser } = useAuth() as any
  const canWrite  = authUser ? hasRole(authUser.roleCode, 'contributor') : false
  const canDelete = authUser ? hasRole(authUser.roleCode, 'manager') : false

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

  const rca: any        = (data as any)?.data ?? {}
  const whys: any[]     = rca.whys ?? []
  const contributors: any[] = rca.contributors ?? []

  const methodMap = buildLookupMap((methodsData as any)?.data)
  const statMap   = buildLookupMap((statusData  as any)?.data)
  const userMap   = buildUserMap  ((usersData   as any)?.data)
  const catMap    = buildLookupMap((catsData    as any)?.data)

  return (
    <div className="space-y-5 max-w-3xl">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="sm" onClick={() => router.back()}>
          <ArrowLeft className="h-4 w-4 mr-1" /> Back
        </Button>
        <h1 className="text-xl font-semibold flex-1 truncate">
          {rca.problemStatement ? rca.problemStatement.slice(0, 80) : `RCA #${rca.id}`}
        </h1>
        <Badge variant="outline">{statMap[rca.statusId] ?? rca.statusId}</Badge>
      </div>

      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-sm">Details</CardTitle></CardHeader>
        <CardContent className="pt-2 grid grid-cols-2 gap-x-8 gap-y-3 text-sm">
          <Row label="Method"      value={methodMap[rca.methodId]} />
          <Row label="Assigned To" value={userMap[rca.assignedTo]} />
          <Row label="Reviewed By" value={userMap[rca.reviewedBy]} />
          <Row label="Reviewed At" value={fmtDateTime(rca.reviewedAt)} />
          <Row label="Created"     value={fmtDateTime(rca.createdAt)} />
          <Row label="Updated"     value={fmtDateTime(rca.updatedAt)} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-sm">Problem Statement</CardTitle></CardHeader>
        <CardContent>
          <p className="text-sm text-foreground whitespace-pre-wrap">{rca.problemStatement ?? '—'}</p>
        </CardContent>
      </Card>

      {rca.notes && (
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm">Notes</CardTitle></CardHeader>
          <CardContent>
            <p className="text-sm text-foreground whitespace-pre-wrap">{rca.notes}</p>
          </CardContent>
        </Card>
      )}

      {whys.length > 0 && (
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm">5 Whys</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            {whys.map((w: any, i: number) => (
              <div key={i} className="flex gap-3 text-sm">
                <span className="text-foreground w-12 shrink-0">Why {w.step}</span>
                <div>
                  <p className="font-medium">{w.why}</p>
                  {w.because && <p className="text-foreground text-xs">Because: {w.because}</p>}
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
            {contributors.map((c: any, i: number) => (
              <div key={i} className="flex gap-3 text-sm items-start">
                <span className="text-foreground w-28 shrink-0 text-xs pt-0.5">{catMap[c.categoryId] ?? 'Unknown category'}</span>
                <div className="flex-1">
                  <p>{c.factor}</p>
                </div>
                {c.isRootCause && <Badge variant="destructive" className="text-xs shrink-0">Root Cause</Badge>}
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
