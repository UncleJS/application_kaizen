import { FormEvent, useState } from 'react'
import { useQuery } from '@/hooks/use-api'
import { api, unwrapList } from '@/lib/api'
import { PageHeader } from '@/components/shared/page-header'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs'
import {
  Table, TableHeader, TableBody, TableRow, TableHead, TableCell,
} from '@/components/ui/table'

const READ_ONLY = new Set(['priorities', 'impacts', 'likelihoods', 'waste-types'])

const TABLES: { id: string; label: string }[] = [
  { id: 'item-types', label: 'Item types' },
  { id: 'categories', label: 'Categories' },
  { id: 'priorities', label: 'Priorities' },
  { id: 'impacts', label: 'Impacts' },
  { id: 'likelihoods', label: 'Likelihoods' },
  { id: 'benefit-types', label: 'Benefit types' },
  { id: 'waste-types', label: 'Waste types' },
]

type Draft = { label: string; sortOrder: string; isActive: boolean }

function isSystemRow(row: Record<string, unknown>) {
  return Boolean(row.isSystem) || row.tenantId == null
}

function LookupTablePanel({ table }: { table: string }) {
  const readOnly = READ_ONLY.has(table)
  const { status, data, refetch } = useQuery(() => api.lookups.manage(table), [table])
  const rows = unwrapList(data)
  const [drafts, setDrafts] = useState<Record<number, Draft>>({})
  const [create, setCreate] = useState({ code: '', label: '', sortOrder: '0' })
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  function draftFor(row: Record<string, unknown>): Draft {
    const id = Number(row.id)
    return drafts[id] ?? {
      label: String(row.label ?? ''),
      sortOrder: String(row.sortOrder ?? 0),
      isActive: Boolean(row.isActive),
    }
  }

  function patchDraft(row: Record<string, unknown>, patch: Partial<Draft>) {
    const id = Number(row.id)
    setDrafts((prev) => ({ ...prev, [id]: { ...draftFor(row), ...prev[id], ...patch } }))
  }

  async function save(row: Record<string, unknown>) {
    const id = Number(row.id)
    const draft = draftFor(row)
    const sortOrder = Number(draft.sortOrder)
    if (!draft.label.trim() || !Number.isFinite(sortOrder)) {
      setError('Label and sort order are required.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      await api.lookups.updateRow(table, id, {
        label: draft.label.trim(),
        sortOrder,
        isActive: draft.isActive,
      })
      await refetch()
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Save failed')
    } finally {
      setBusy(false)
    }
  }

  async function archive(id: number) {
    setBusy(true)
    setError(null)
    try {
      await api.lookups.archiveRow(table, id)
      await refetch()
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Archive failed')
    } finally {
      setBusy(false)
    }
  }

  async function onCreate(e: FormEvent) {
    e.preventDefault()
    const sortOrder = Number(create.sortOrder)
    if (!create.code.trim() || !create.label.trim() || !Number.isFinite(sortOrder)) {
      setError('Code, label, and sort order are required.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      await api.lookups.createRow(table, {
        code: create.code.trim(),
        label: create.label.trim(),
        sortOrder,
      })
      setCreate({ code: '', label: '', sortOrder: '0' })
      await refetch()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Create failed')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-4">
      {!readOnly && <form onSubmit={onCreate} className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
        <div className="space-y-1.5">
          <Label htmlFor={`lookup-${table}-code`}>Code</Label>
          <Input id={`lookup-${table}-code`} value={create.code} onChange={(e) => setCreate((c) => ({ ...c, code: e.target.value }))} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={`lookup-${table}-label`}>Label</Label>
          <Input id={`lookup-${table}-label`} value={create.label} onChange={(e) => setCreate((c) => ({ ...c, label: e.target.value }))} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={`lookup-${table}-sortOrder`}>Sort order</Label>
          <Input id={`lookup-${table}-sortOrder`} value={create.sortOrder} onChange={(e) => setCreate((c) => ({ ...c, sortOrder: e.target.value }))} />
        </div>
        <Button type="submit" size="sm" disabled={busy}>Add row</Button>
      </form>}

      {status === 'loading' || status === 'idle' ? (
        <p className="text-sm text-foreground">Loading…</p>
      ) : null}
      {status === 'error' && <p className="text-sm text-destructive">Failed to load.</p>}
      {error && <p className="text-sm text-destructive">{error}</p>}

      {status === 'success' && (
        <div className="rounded-md border border-border/60 overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Code</TableHead>
                <TableHead>Label</TableHead>
                <TableHead>Sort</TableHead>
                <TableHead>Active</TableHead>
                <TableHead className="w-40 text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row) => {
                const locked = readOnly || isSystemRow(row)
                const draft = draftFor(row)
                return (
                  <TableRow key={String(row.id ?? '')}>
                    <TableCell className="font-mono text-xs">
                      {String(row.code ?? '')}
                      {locked && <Badge variant="outline" className="ml-2 text-xs">System</Badge>}
                    </TableCell>
                    <TableCell>
                      {locked ? String(row.label ?? '') : (
                        <Input
                          value={draft.label}
                          onChange={(e) => patchDraft(row, { label: e.target.value })}
                        />
                      )}
                    </TableCell>
                    <TableCell>
                      {locked ? String(row.sortOrder ?? '') : (
                        <Input
                          className="w-20"
                          value={draft.sortOrder}
                          onChange={(e) => patchDraft(row, { sortOrder: e.target.value })}
                        />
                      )}
                    </TableCell>
                    <TableCell>
                      {locked ? (
                        <Badge variant="outline" className="text-xs">{row.isActive ? 'Yes' : 'No'}</Badge>
                      ) : (
                        <label className="flex items-center gap-2 text-sm">
                          <input
                            type="checkbox"
                            checked={draft.isActive}
                            onChange={(e) => patchDraft(row, { isActive: e.target.checked })}
                          />
                          Active
                        </label>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      {locked ? (
                        <span className="text-xs text-foreground">Read-only</span>
                      ) : (
                        <div className="flex justify-end gap-1">
                          <Button type="button" size="sm" variant="outline" className="h-7 px-2 text-xs" disabled={busy} onClick={() => save(row)}>
                            Save
                          </Button>
                          <Button type="button" size="sm" variant="ghost" className="h-7 px-2 text-xs" disabled={busy} onClick={() => archive(Number(row.id))}>
                            Archive
                          </Button>
                        </div>
                      )}
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  )
}

export default function AdminLookupsPage() {
  const [table, setTable] = useState(TABLES[0].id)

  return (
    <div className="space-y-6">
      <PageHeader
        title="Lookups"
        description="Tenant lookup values. System rows are read-only."
      />
      <Tabs value={table} onValueChange={setTable}>
        <TabsList className="flex h-auto flex-wrap justify-start">
          {TABLES.map((t) => (
            <TabsTrigger key={t.id} value={t.id}>{t.label}</TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value={table} className="mt-4">
          <LookupTablePanel key={table} table={table} />
        </TabsContent>
      </Tabs>
    </div>
  )
}
