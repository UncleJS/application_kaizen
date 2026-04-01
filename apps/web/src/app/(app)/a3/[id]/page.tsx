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
      <p className="text-xs text-muted-foreground">{label}</p>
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
        <p className="text-sm text-muted-foreground whitespace-pre-wrap">{content}</p>
      </CardContent>
    </Card>
  )
}

export default function A3DetailPage() {
  const { id } = useParams<{ id: string }>()
  const router = useRouter()

  const { status: authStatus, user: authUser } = useAuth() as any
  const canWrite  = authUser ? hasRole(authUser.roleCode, 'contributor') : false
  const canDelete = authUser ? hasRole(authUser.roleCode, 'manager') : false

  const { status, data, error } = useQuery(() => api.a3.get(Number(id)), [id])
  const { data: statusData }    = useQuery(() => api.lookups.statuses('a3'), [])
  const { data: usersData }     = useQuery(() => api.lookups.users(), [])
  const { data: itemsData }     = useQuery(() => api.items.list({}), [])

  if (status === 'loading' || status === 'idle') {
    return <div className="text-sm text-muted-foreground">Loading…</div>
  }
  if (status === 'error') {
    return <div className="text-sm text-destructive">Error: {error}</div>
  }

  const a3: any = (data as any)?.data ?? {}
  const items: any[] = (itemsData as any)?.data ?? []

  const statMap   = buildLookupMap((statusData as any)?.data)
  const userMap   = buildUserMap  ((usersData  as any)?.data)
  const linkedItem = items.find((i: any) => i.id === a3.itemId)

  return (
    <div className="space-y-5 max-w-3xl">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="sm" onClick={() => router.back()}>
          <ArrowLeft className="h-4 w-4 mr-1" /> Back
        </Button>
        <h1 className="text-xl font-semibold flex-1 truncate">{a3.title}</h1>
        <Badge variant="outline">{statMap[a3.statusId] ?? a3.statusId}</Badge>
      </div>

      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-sm">Details</CardTitle></CardHeader>
        <CardContent className="pt-2 grid grid-cols-2 gap-x-8 gap-y-3 text-sm">
          <Row label="Owner"       value={userMap[a3.assignedTo]} />
          <Row label="Linked Item" value={linkedItem ? `#${linkedItem.refNumber ?? linkedItem.id} ${linkedItem.title?.slice(0, 40)}` : a3.itemId ? String(a3.itemId) : undefined} />
          <Row label="Created"     value={fmtDateTime(a3.createdAt)} />
          <Row label="Updated"     value={fmtDateTime(a3.updatedAt)} />
        </CardContent>
      </Card>

      <Section title="Background"          content={a3.background} />
      <Section title="Current State"       content={a3.currentState} />
      <Section title="Goal / Target"       content={a3.goal} />
      <Section title="Root Cause Summary"  content={a3.rootCauseSummary} />
      <Section title="Countermeasures"     content={a3.countermeasures} />
      <Section title="Implementation Plan" content={a3.implementationPlan} />
      <Section title="Results"             content={a3.results} />
      <Section title="Follow-up"           content={a3.followUp} />

      <div className="flex gap-2">
        {canWrite && (
          <Link href={`/a3/${id}/edit`}>
            <Button variant="outline" size="sm">Edit</Button>
          </Link>
        )}
      </div>
    </div>
  )
}
