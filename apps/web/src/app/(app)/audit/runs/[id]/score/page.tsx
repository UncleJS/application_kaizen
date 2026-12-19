import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { useAuth } from '@/lib/auth-context'
import { useQuery, useMutation } from '@/hooks/use-api'
import { api, unwrapRecord } from '@/lib/api'
import { hasRole } from '@/lib/utils'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { ArrowLeft } from 'lucide-react'
import { AuthPhoto } from '@/components/shared/auth-photo'
import { Link, useNavigate, useParams } from 'react-router-dom'

type ScoreRow = {
  templateItemId: number
  question: string
  guidance: string
  maxScore: number
  score: string
  note: string
  photoUrl: string
  /** The saved photo was removed here; send photoUrl: null to clear it. */
  photoCleared: boolean
}

export default function ScoreAuditRunPage() {
  const id = useParams().id
  const router = useNavigate()

  const auth = useAuth()
  const authUser = auth.status === 'authenticated' ? auth.user : null
  const canWrite = authUser ? hasRole(authUser.roleCode, 'contributor') : false

  const { status, data, error, refetch } = useQuery(() => api.audit.runs.get(Number(id)), [id])
  const run = useMemo(() => unwrapRecord(data), [data])
  const templateId = Number(run.templateId ?? 0)

  const { status: templateStatus, data: templateData } = useQuery(() => {
    if (!templateId) {
      return Promise.resolve({ success: true, data: {} as Record<string, unknown> })
    }
    return api.audit.templates.get(templateId)
  }, [templateId])

  const template = useMemo(() => unwrapRecord(templateData), [templateData])
  const templateItemsRaw = template.items as Record<string, unknown>[] | undefined
  const runItemsRaw = run.items as Record<string, unknown>[] | undefined
  const templateItems = useMemo(() => templateItemsRaw ?? [], [templateItemsRaw])
  const runItems = useMemo(() => runItemsRaw ?? [], [runItemsRaw])

  const templateById = useMemo(() => {
    const m = new Map<number, Record<string, unknown>>()
    for (const t of templateItems) m.set(Number(t.id ?? 0), t)
    return m
  }, [templateItems])

  const [rows, setRows] = useState<ScoreRow[]>([])
  // Completing locks the run, so it is opt-in and confirmed on save.
  const [markComplete, setMarkComplete] = useState(false)
  const [uploadingIdx, setUploadingIdx] = useState<number | null>(null)
  const [photoError, setPhotoError] = useState<string | null>(null)

  useEffect(() => {
    if (status !== 'success' || templateStatus !== 'success') return

    if (!runItems.length) {
      setRows((prev) => (prev.length === 0 ? prev : []))
      return
    }

    const seeded: ScoreRow[] = runItems.map((r) => {
      const templateItemId = Number(r.templateItemId ?? 0)
      const t = templateById.get(templateItemId)
      return {
        templateItemId,
        // The run endpoint returns each scored item's question even after the
        // question was removed from the template; the template is a fallback.
        question: String(r.question ?? t?.question ?? `Checklist item #${templateItemId}`),
        guidance: String(r.guidance ?? t?.guidance ?? ''),
        maxScore: Number(r.maxScore ?? t?.maxScore ?? 5),
        score: r.score == null ? '' : String(r.score),
        note: String(r.note ?? ''),
        photoUrl: String(r.photoUrl ?? ''),
        photoCleared: false,
      }
    })

    setRows((prev) => {
      const same = prev.length === seeded.length && prev.every((p, i) => {
        const n = seeded[i]
        return n
          && p.templateItemId === n.templateItemId
          && p.question === n.question
          && p.guidance === n.guidance
          && p.maxScore === n.maxScore
          && p.score === n.score
          && p.note === n.note
      })
      return same ? prev : seeded
    })
  }, [status, templateStatus, runItems, templateById])

  const { mutate, pending, error: submitError } = useMutation((body: unknown) =>
    api.audit.runs.score(Number(id), body),
  )
  const { mutate: backfill, pending: backfillPending, error: backfillError } = useMutation(() =>
    api.audit.runs.backfill(Number(id)),
  )

  function setScore(idx: number, score: string) {
    setRows((prev) => prev.map((r, i) => (i === idx ? { ...r, score } : r)))
  }

  function setNote(idx: number, note: string) {
    setRows((prev) => prev.map((r, i) => (i === idx ? { ...r, note } : r)))
  }

  async function onPhoto(idx: number, file: File | undefined) {
    if (!file) return
    setPhotoError(null)
    setUploadingIdx(idx)
    try {
      const { photoUrl } = await api.uploads.auditPhoto(file)
      setRows((prev) => prev.map((r, i) => (i === idx ? { ...r, photoUrl, photoCleared: false } : r)))
    } catch (e: unknown) {
      setPhotoError(e instanceof Error ? e.message : 'Photo upload failed')
    } finally {
      setUploadingIdx(null)
    }
  }

  function removePhoto(idx: number) {
    setRows((prev) => prev.map((r, i) => (i === idx ? { ...r, photoUrl: '', photoCleared: true } : r)))
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()

    const payload: Array<{ templateItemId: number; score: number | null; note: string; photoUrl?: string | null }> = []
    const photoField = (r: ScoreRow) =>
      r.photoUrl ? { photoUrl: r.photoUrl } : r.photoCleared ? { photoUrl: null } : {}

    for (const r of rows) {
      if (r.score.trim()) {
        const scoreNum = Number(r.score)
        if (!Number.isFinite(scoreNum) || scoreNum < 0 || scoreNum > r.maxScore) {
          alert(`Score for "${r.question}" must be between 0 and ${r.maxScore}.`)
          return
        }
        payload.push({
          templateItemId: r.templateItemId,
          score: scoreNum,
          note: r.note,
          ...photoField(r),
        })
      } else {
        payload.push({
          templateItemId: r.templateItemId,
          score: null,
          note: r.note,
          ...photoField(r),
        })
      }
    }

    if (payload.length === 0) {
      alert('Enter at least one score before saving.')
      return
    }

    if (markComplete && !window.confirm("Completing locks the run; scores can't be changed. Save and complete this run?")) {
      return
    }

    const result = await mutate({ scores: payload, markComplete })
    if (result) {
      router(`/audit/runs/${id}`)
    }
  }

  async function onBackfill() {
    const result = await backfill(undefined)
    if (result) {
      await refetch()
    }
  }

  if (status === 'loading' || status === 'idle' || templateStatus === 'loading' || templateStatus === 'idle') {
    return <div className="text-sm text-foreground">Loading…</div>
  }
  if (status === 'error') {
    return <div className="text-sm text-destructive">Error: {error}</div>
  }
  if (!canWrite) {
    return <div className="text-sm text-destructive">You do not have permission to score audit runs.</div>
  }

  return (
    <div className="max-w-3xl space-y-4">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="sm" onClick={() => router(-1)}>
          <ArrowLeft className="h-4 w-4 mr-1" /> Back
        </Button>
        <h1 className="text-xl font-semibold">Score Audit Run</h1>
      </div>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm">Checklist scoring</CardTitle>
        </CardHeader>
        <CardContent>
          {rows.length === 0 ? (
            <div className="space-y-2">
              <p className="text-sm text-foreground">No checklist items found for this run.</p>
              <p className="text-xs text-foreground">
                Checklist items are defined when creating an Audit Template (Templates tab → New Template → Checklist Items).
                This run was started from a template without checklist items, so there is nothing to score.
              </p>
              <div className="flex gap-2 pt-1">
                <Button type="button" onClick={onBackfill} disabled={backfillPending}>
                  {backfillPending ? 'Backfilling…' : 'Backfill from Template'}
                </Button>
                {templateId > 0 && (
                  <Button asChild variant="outline" size="sm">
                    <Link to={`/audit/templates/${templateId}`}>View Template</Link>
                  </Button>
                )}
                <Button asChild size="sm">
                  <Link to="/audit/templates/new">New Template</Link>
                </Button>
                <Button asChild variant="outline" size="sm">
                  <Link to="/audit/runs/new">New Run</Link>
                </Button>
              </div>
              {backfillError && <p className="text-sm text-destructive">{backfillError}</p>}
            </div>
          ) : (
            <form onSubmit={onSubmit} className="space-y-4">
              {rows.map((r, idx) => (
                <div key={`${r.templateItemId}-${idx}`} className="border border-border rounded-md p-3 space-y-3">
                  <div>
                    <p className="text-sm font-medium">{r.question}</p>
                    {r.guidance && <p className="text-xs text-foreground mt-1">{r.guidance}</p>}
                    <p className="text-xs text-foreground mt-1">Max score: {r.maxScore}</p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-start">
                    <div className="space-y-1">
                      <Label htmlFor={`score-${idx}`}>Score (0–{r.maxScore})</Label>
                      <Input
                        id={`score-${idx}`}
                        type="number"
                        min={0}
                        max={r.maxScore}
                        step={1}
                        value={r.score}
                        onChange={(e) => setScore(idx, e.target.value)}
                        placeholder="Enter score"
                      />
                    </div>
                    <div className="sm:col-span-2 space-y-1">
                      <Label htmlFor={`note-${idx}`}>Note</Label>
                      <Textarea
                        id={`note-${idx}`}
                        rows={2}
                        value={r.note}
                        onChange={(e) => setNote(idx, e.target.value)}
                        placeholder="Optional observation…"
                      />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor={`photo-${idx}`}>Photo</Label>
                    <Input
                      id={`photo-${idx}`}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      disabled={uploadingIdx === idx}
                      onChange={(e) => {
                        const file = e.target.files?.[0]
                        void onPhoto(idx, file)
                      }}
                    />
                    {uploadingIdx === idx && <p className="text-xs text-foreground">Uploading…</p>}
                    {r.photoUrl && (
                      <div className="space-y-2">
                        <AuthPhoto photoUrl={r.photoUrl} />
                        <Button type="button" variant="outline" size="sm" onClick={() => removePhoto(idx)}>
                          Remove photo
                        </Button>
                      </div>
                    )}
                    {r.photoCleared && <p className="text-xs text-foreground">Photo will be removed when you save.</p>}
                  </div>
                </div>
              ))}

              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={markComplete}
                  onChange={(e) => setMarkComplete(e.target.checked)}
                />
                Mark run as complete
              </label>
              {markComplete && (
                <p className="text-xs text-foreground">
                  Completing locks the run; scores can't be changed afterwards.
                </p>
              )}

              {submitError && <p className="text-sm text-destructive">{submitError}</p>}
              {photoError && <p className="text-sm text-destructive">{photoError}</p>}

              <div className="flex gap-2 pt-1">
                <Button type="submit" disabled={pending || rows.length === 0}>
                  {pending ? 'Saving…' : 'Save Scores'}
                </Button>
                <Button type="button" variant="outline" onClick={() => router(-1)}>
                  Cancel
                </Button>
              </div>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

