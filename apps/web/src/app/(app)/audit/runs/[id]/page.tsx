'use client'

import { useParams, useRouter } from 'next/navigation'
import Link from 'next/link'
import { useQuery } from '@/hooks/use-api'
import { api } from '@/lib/api'
import { fmtDateTime, fmtDate, hasRole } from '@/lib/utils'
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

export default function AuditRunDetailPage() {
  const { id } = useParams<{ id: string }>()
  const router = useRouter()

  const { status: authStatus, user: authUser } = useAuth() as any
  const canWrite  = authUser ? hasRole(authUser.roleCode, 'contributor') : false
  const canDelete = authUser ? hasRole(authUser.roleCode, 'manager') : false

  const { status, data, error }    = useQuery(() => api.audit.runs.get(Number(id)), [id])
  const { data: templatesData }    = useQuery(() => api.audit.templates.list(), [])
  const { data: statusData }       = useQuery(() => api.lookups.statuses('audit_run'), [])
  const { data: usersData }        = useQuery(() => api.lookups.users(), [])

  if (status === 'loading' || status === 'idle') {
    return <div className="text-sm text-foreground">Loading…</div>
  }
  if (status === 'error') {
    return <div className="text-sm text-destructive">Error: {error}</div>
  }

  const run: any = (data as any)?.data ?? {}
  const templates: any[] = (templatesData as any)?.data ?? []

  const statMap  = buildLookupMap((statusData  as any)?.data)
  const userMap  = buildUserMap  ((usersData   as any)?.data)
  const templateMap = buildLookupMap(templates.map((t: any) => ({ id: t.id, label: t.name })))

  const scoreStr = (run.totalScore != null && run.maxScore != null)
    ? `${run.totalScore} / ${run.maxScore}`
    : undefined

  return (
    <div className="space-y-5 max-w-3xl">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="sm" onClick={() => router.back()}>
          <ArrowLeft className="h-4 w-4 mr-1" /> Back
        </Button>
        <h1 className="text-xl font-semibold flex-1 truncate">
          {templateMap[run.templateId] ? `${templateMap[run.templateId]} — Audit Run` : `Audit Run #${run.id}`}
        </h1>
        <Badge variant="outline">{statMap[run.statusId] ?? run.statusId}</Badge>
      </div>

      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-sm">Details</CardTitle></CardHeader>
        <CardContent className="pt-2 grid grid-cols-2 gap-x-8 gap-y-3 text-sm">
          <Row label="Template"     value={templateMap[run.templateId]} />
          <Row label="Auditor"      value={userMap[run.assignedTo]} />
          <Row label="Score"        value={scoreStr} />
          <Row label="Scheduled"    value={fmtDate(run.scheduledAt)} />
          <Row label="Conducted"    value={fmtDateTime(run.conductedAt)} />
          <Row label="Created"      value={fmtDateTime(run.createdAt)} />
        </CardContent>
      </Card>

      {run.notes && (
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm">Notes</CardTitle></CardHeader>
          <CardContent>
            <p className="text-sm text-foreground whitespace-pre-wrap">{run.notes}</p>
          </CardContent>
        </Card>
      )}

      <div className="flex gap-2">
        {canWrite && (
          <Link href={`/audit/runs/${id}/edit`}>
            <Button variant="outline" size="sm">Edit</Button>
          </Link>
        )}
      </div>
    </div>
  )
}
