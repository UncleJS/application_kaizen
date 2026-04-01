'use client'

import { useParams, useRouter } from 'next/navigation'
import Link from 'next/link'
import { useQuery } from '@/hooks/use-api'
import { api } from '@/lib/api'
import { fmtDateTime, fmtDate, isOverdue } from '@/lib/utils'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { ArrowLeft } from 'lucide-react'

export default function ItemDetailPage() {
  const { id } = useParams<{ id: string }>()
  const router = useRouter()

  const { status, data, error } = useQuery(() => api.items.get(Number(id)), [id])
  const { data: histData } = useQuery(() => api.items.history(Number(id)), [id])

  if (status === 'loading' || status === 'idle') {
    return <div className="text-sm text-muted-foreground">Loading…</div>
  }
  if (status === 'error') {
    return <div className="text-sm text-destructive">Error: {error}</div>
  }

  const item = (data as any)?.data ?? {}
  const history: any[] = (histData as any)?.data ?? []

  return (
    <div className="space-y-5 max-w-3xl">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="sm" onClick={() => router.back()}>
          <ArrowLeft className="h-4 w-4 mr-1" /> Back
        </Button>
        <h1 className="text-xl font-semibold flex-1 truncate">{item.title}</h1>
        <Badge variant="outline">{item.statusCode}</Badge>
      </div>

      <Card>
        <CardContent className="pt-5 grid grid-cols-2 gap-x-8 gap-y-3 text-sm">
          <Row label="Type"       value={item.itemTypeCode} />
          <Row label="Category"   value={item.categoryCode} />
          <Row label="Priority"   value={item.priorityCode} />
          <Row label="Impact"     value={item.impactCode} />
          <Row label="Due"        value={fmtDate(item.dueDate)} highlight={isOverdue(item.dueDate)} />
          <Row label="Assigned"   value={`${item.assignedFirstName ?? ''} ${item.assignedLastName ?? item.assignedEmail ?? '—'}`.trim()} />
          <Row label="Created"    value={fmtDateTime(item.createdAt)} />
          <Row label="Updated"    value={fmtDateTime(item.updatedAt)} />
        </CardContent>
      </Card>

      {item.description && (
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm">Description</CardTitle></CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground whitespace-pre-wrap">{item.description}</p>
          </CardContent>
        </Card>
      )}

      <div className="flex gap-2">
        <Link href={`/items/${id}/edit`}>
          <Button variant="outline" size="sm">Edit</Button>
        </Link>
      </div>

      {/* Audit history */}
      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-sm">History</CardTitle></CardHeader>
        <CardContent className="space-y-1">
          {history.length === 0 && <p className="text-xs text-muted-foreground">No history yet.</p>}
          {history.map((h: any, i: number) => (
            <div key={i} className="flex gap-2 text-xs py-1 border-b border-border/30 last:border-0">
              <span className="text-muted-foreground w-36 shrink-0">{fmtDateTime(h.createdAt)}</span>
              <span className="font-medium">{h.action}</span>
              {h.diff && <span className="text-muted-foreground">{JSON.stringify(h.diff)}</span>}
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  )
}

function Row({ label, value, highlight }: { label: string; value?: string | null; highlight?: boolean }) {
  return (
    <div>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className={`font-medium ${highlight ? 'text-destructive' : ''}`}>{value ?? '—'}</p>
    </div>
  )
}
