import { useQuery } from '@/hooks/use-api'
import { api, listAllTemplates, unwrapList, unwrapRecord} from '@/lib/api'
import { fmtDateTime, fmtDate, hasRole } from '@/lib/utils'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { ArrowLeft } from 'lucide-react'
import { AuthPhoto } from '@/components/shared/auth-photo'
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

export default function AuditRunDetailPage() {
  const id = useParams().id
  const router = useNavigate()

  const auth    = useAuth()
  const authUser = auth.status === 'authenticated' ? auth.user : null
  const canWrite  = authUser ? hasRole(authUser.roleCode, 'contributor') : false
  const canArchive = authUser ? hasRole(authUser.roleCode, 'manager') : false

  const { status, data, error }    = useQuery(() => api.audit.runs.get(Number(id)), [id])
  const { data: templatesData }    = useQuery(() => listAllTemplates(), [])
  const { data: statusData }       = useQuery(() => api.lookups.statuses('audit_run'), [])
  const { data: usersData }        = useQuery(() => api.lookups.users(), [])

  if (status === 'loading' || status === 'idle') {
    return <div className="text-sm text-foreground">Loading…</div>
  }
  if (status === 'error') {
    return <div className="text-sm text-destructive">Error: {error}</div>
  }

  const run = unwrapRecord(data) ?? {}
  const templates: Record<string, unknown>[] = unwrapList(templatesData)

  const statMap  = buildLookupMap(unwrapList(statusData ))
  const userMap  = buildUserMap  (unwrapList(usersData  ))
  const templateMap = buildLookupMap(templates.map((t: Record<string, unknown>) => ({ id: t.id, label: t.name })))

  const scoreStr = (run.totalScore != null && run.maxScore != null)
    ? `${run.totalScore} / ${run.maxScore}`
    : undefined

  return (
    <div className="space-y-5 max-w-3xl">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="sm" onClick={() => router(-1)}>
          <ArrowLeft className="h-4 w-4 mr-1" /> Back
        </Button>
        <h1 className="text-xl font-semibold flex-1 truncate">
          {templateMap[run.templateId as number] ? `${templateMap[run.templateId as number]} — Audit Run` : `Audit Run #${run.id}`}
        </h1>
        <Badge variant="outline">{statMap[run.statusId as number] ?? String(run.statusId ?? '')}</Badge>
      </div>

      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-sm">Details</CardTitle></CardHeader>
        <CardContent className="pt-2 grid grid-cols-2 gap-x-8 gap-y-3 text-sm">
          <Row label="Template"     value={templateMap[run.templateId as number]} />
          <Row label="Auditor"      value={userMap[run.assignedTo as number]} />
          <Row label="Score"        value={scoreStr} />
          <Row label="Scheduled"    value={fmtDate(String(run.scheduledAt ?? ""))} />
          <Row label="Conducted"    value={fmtDateTime(String(run.conductedAt ?? ""))} />
          <Row label="Created"      value={fmtDateTime(String(run.createdAt ?? ""))} />
        </CardContent>
      </Card>

      {Array.isArray(run.items) && run.items.length > 0 && (
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm">Scores</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            {(run.items as Record<string, unknown>[]).map((item) => (
              <div key={String(item.id)} className="text-sm border-b border-border/60 pb-3 last:border-0">
                <p className="font-medium">
                  {item.question ? String(item.question) : `Checklist item #${String(item.templateItemId ?? item.id)}`}
                  {item.itemIsActive === false && (
                    <span className="ml-2 text-xs font-normal text-foreground">(removed from template)</span>
                  )}
                </p>
                <p className="text-foreground">
                  Score: {item.score == null ? '—' : String(item.score)}
                  {item.maxScore != null && ` / ${String(item.maxScore)}`}
                </p>
                {!!item.note && <p className="whitespace-pre-wrap">{String(item.note)}</p>}
                {!!item.photoUrl && <AuthPhoto photoUrl={String(item.photoUrl)} />}
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {!!run.notes && (
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm">Notes</CardTitle></CardHeader>
          <CardContent>
            <p className="text-sm text-foreground whitespace-pre-wrap">{String(run.notes ?? "")}</p>
          </CardContent>
        </Card>
      )}

      <div className="flex gap-2">
        {canWrite && (
          <Link to={`/audit/runs/${id}/score`}>
            <Button size="sm">Score Run</Button>
          </Link>
        )}
        {canWrite && (
          <Link to={`/audit/runs/${id}/edit`}>
            <Button variant="outline" size="sm">Edit</Button>
          </Link>
        )}
        {canArchive && (
          <ArchiveButton noun="audit run" archive={() => api.audit.runs.archive(Number(id))} onDone={() => router('/audit')} />
        )}
      </div>
    </div>
  )
}
