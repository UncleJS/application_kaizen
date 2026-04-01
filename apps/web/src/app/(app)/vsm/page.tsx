'use client'

import { useState, useCallback } from 'react'
import Link from 'next/link'
import { useQuery, useMutation } from '@/hooks/use-api'
import { api } from '@/lib/api'
import { fmtDate, fmtDateTime, hasRole } from '@/lib/utils'
import { useAuth } from '@/lib/auth-context'
import { PageHeader } from '@/components/shared/page-header'
import { EmptyState } from '@/components/shared/empty-state'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Table, TableHeader, TableBody, TableRow, TableHead, TableCell,
} from '@/components/ui/table'
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import ReactFlow, {
  Background, Controls, MiniMap,
  useNodesState, useEdgesState,
  addEdge, Connection,
} from 'reactflow'
import 'reactflow/dist/style.css'
import {
  PlusCircle, GitBranch, ArrowLeft, Save, MoreHorizontal,
} from 'lucide-react'

// ─── Map list view ────────────────────────────────────────────────────────────

function MapList({ onSelect }: { onSelect: (id: number, title: string) => void }) {
  const { status, data } = useQuery(() => api.vsm.list(), [])
  const rows: any[] = (data as any)?.data ?? []

  const { status: authStatus, user: authUser } = useAuth() as any
  const canWrite  = authUser ? hasRole(authUser.roleCode, 'contributor') : false
  const canDelete = authUser ? hasRole(authUser.roleCode, 'manager') : false

  return (
    <div className="space-y-6">
      <PageHeader
        title="Value Stream Maps"
        description="Visualise and optimise end-to-end value streams across your processes."
        action={canWrite ? (
          <Button asChild size="sm">
            <Link href="/vsm/new"><PlusCircle className="mr-2 h-4 w-4" />New Map</Link>
          </Button>
        ) : undefined}
      />

      {status === 'loading' || status === 'idle' ? (
        <div className="py-20 text-center text-sm text-muted-foreground">Loading…</div>
      ) : rows.length === 0 ? (
        <EmptyState
          icon={GitBranch}
          title="No value stream maps"
          description="Create your first VSM to visualise flow and identify waste in your process."
          action={canWrite ? <Button asChild size="sm"><Link href="/vsm/new"><PlusCircle className="mr-2 h-4 w-4" />New Map</Link></Button> : undefined}
        />
      ) : (
        <div className="rounded-md border border-border overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead><span className="text-xs font-semibold uppercase tracking-wide">Map Title</span></TableHead>
                <TableHead><span className="text-xs font-semibold uppercase tracking-wide">State</span></TableHead>
                <TableHead><span className="text-xs font-semibold uppercase tracking-wide">Updated</span></TableHead>
                <TableHead className="w-10" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row: any) => (
                <TableRow key={row.id} className="hover:bg-accent/30 cursor-pointer" onClick={() => onSelect(row.id, row.name)}>
                  <TableCell className="font-medium">{row.name}</TableCell>
                  <TableCell>
                    <Badge variant="outline" className="text-xs capitalize">{row.mapStateCode ?? '—'}</Badge>
                  </TableCell>
                  <TableCell className="text-muted-foreground text-sm">{fmtDate(row.updatedAt)}</TableCell>
                  <TableCell>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon" className="h-7 w-7" onClick={e => e.stopPropagation()}>
                          <MoreHorizontal className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onClick={() => onSelect(row.id, row.name)}>Open Canvas</DropdownMenuItem>
                        {canWrite && (
                          <DropdownMenuItem asChild>
                            <Link href={`/vsm/${row.id}/edit`}>Edit Details</Link>
                          </DropdownMenuItem>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  )
}

// ─── Canvas view ──────────────────────────────────────────────────────────────

function MapCanvas({ id, title, onBack }: { id: number; title: string; onBack: () => void }) {
  const { data } = useQuery(() => api.vsm.get(id), [id])
  const { mutate: save, pending: saving } = useMutation((payload: any) => api.vsm.saveCanvas(id, payload))

  const { status: authStatus, user: authUser } = useAuth() as any
  const canWrite = authUser ? hasRole(authUser.roleCode, 'contributor') : false

  const mapData = (data as any)?.data
  const [nodes, setNodes, onNodesChange] = useNodesState(mapData?.nodes ?? [])
  const [edges, setEdges, onEdgesChange] = useEdgesState(mapData?.edges ?? [])
  const [dirty, setDirty] = useState(false)

  const onConnect = useCallback((params: Connection) => {
    setEdges(eds => addEdge(params, eds))
    setDirty(true)
  }, [setEdges])

  const handleSave = async () => {
    await save({ nodes, edges })
    setDirty(false)
  }

  return (
    <div className="flex flex-col h-[calc(100vh-4rem)]">
      {/* Toolbar */}
      <div className="flex items-center gap-3 px-4 py-2 border-b border-border bg-card shrink-0">
        <Button variant="ghost" size="sm" onClick={onBack} className="gap-1.5 text-muted-foreground">
          <ArrowLeft className="h-4 w-4" />Back
        </Button>
        <div className="h-4 w-px bg-border" />
        <span className="text-sm font-semibold flex-1 truncate">{title}</span>
        {dirty && <span className="text-xs text-muted-foreground">Unsaved changes</span>}
        {canWrite && (
          <Button
            size="sm"
            onClick={handleSave}
            disabled={!dirty || saving}
          >
            <Save className="h-3.5 w-3.5" />
            {saving ? 'Saving…' : 'Save'}
          </Button>
        )}
      </div>

      {/* Canvas */}
      <div className="flex-1 relative">
        <ReactFlow
          nodes={nodes}
          edges={edges}
          onNodesChange={e => { onNodesChange(e); setDirty(true) }}
          onEdgesChange={e => { onEdgesChange(e); setDirty(true) }}
          onConnect={onConnect}
          fitView
        >
          <Background color="hsl(var(--border))" gap={16} />
          <Controls />
          <MiniMap
            nodeColor={() => 'hsl(var(--muted))'}
            maskColor="hsl(var(--background) / 0.7)"
          />
        </ReactFlow>
      </div>
    </div>
  )
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function VsmPage() {
  const [selected, setSelected] = useState<{ id: number; title: string } | null>(null)

  if (selected) {
    return <MapCanvas id={selected.id} title={selected.title} onBack={() => setSelected(null)} />
  }

  return <MapList onSelect={(id, title) => setSelected({ id, title })} />
}
