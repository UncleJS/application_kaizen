import { useState, useCallback, useRef, useEffect, createContext, useContext } from 'react'
import { useRecordVersion } from '@/hooks/use-record-version'
import { StaleWriteBanner } from '@/components/shared/stale-write-banner'
import { useQuery, useMutation } from '@/hooks/use-api'
import { api, listAllVsmMaps, unwrapList, unwrapRecord } from '@/lib/api'
import { fmtDate, hasRole } from '@/lib/utils'
import { useAuth } from '@/lib/auth-context'
import { PageHeader } from '@/components/shared/page-header'
import { EmptyState } from '@/components/shared/empty-state'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Table, TableHeader, TableBody, TableRow, TableHead, TableCell,
} from '@/components/ui/table'
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import ReactFlow, {
  Background, Controls, MiniMap,
  useNodesState, useEdgesState, Connection, Node, Edge, EdgeProps, NodeChange, EdgeChange,
  NodeProps, Handle, Position,
  NodeMouseHandler, ReactFlowInstance,
  MarkerType, getBezierPath,
  useReactFlow,
} from 'reactflow'
import 'reactflow/dist/style.css'
import {
  PlusCircle, GitBranch, ArrowLeft, Save, MoreHorizontal, X, ChevronRight, ChevronLeft, Trash2,
} from 'lucide-react'
import { Link } from 'react-router-dom'

// ─── Types ────────────────────────────────────────────────────────────────────

interface DbNode {
  id: number
  mapId: number
  nodeTypeId: number
  label: string
  positionX: number
  positionY: number
  cycleTime?: string | null
  leadTime?: string | null
  inventory?: string | null
  operators?: number | null
}

interface DbEdge {
  id: number
  mapId: number
  sourceId: number
  targetId: number
  edgeTypeId?: number | null
  label?: string | null
}

interface NodeData {
  label: string
  nodeTypeId: number
  nodeTypeCode?: string   // e.g. 'process', 'inventory', …
  nodeTypeLabel?: string
  nodeTypeShape?: string  // rect | triangle | burst | databox | external | timeline
  cycleTime?: string
  leadTime?: string
  inventory?: string
  operators?: number
}

interface VsmNodeType {
  id: number
  code: string
  label: string
  icon?: string | null
  shape: string   // rect | triangle | burst | databox | external | timeline
  sortOrder: number
}

interface VsmEdgeType {
  id: number
  code: string
  label: string
  lineStyle: string  // solid-arrow | hollow-arrow | dashed | zigzag
  sortOrder: number
}

// ─── Adapters: DB ↔ React Flow ───────────────────────────────────────────────

function dbNodesToRF(dbNodes: DbNode[], nodeTypes: VsmNodeType[]): Node<NodeData>[] {
  return dbNodes.map((n) => {
    const nt = nodeTypes.find(t => t.id === n.nodeTypeId)
    return {
      id: String(n.id),
      type: 'vsm',
      position: { x: n.positionX, y: n.positionY },
      data: {
        label:          n.label,
        nodeTypeId:     n.nodeTypeId,
        nodeTypeCode:   nt?.code,
        nodeTypeLabel:  nt?.label ?? '',
        nodeTypeShape:  nt?.shape ?? 'rect',
        cycleTime:      n.cycleTime  ?? undefined,
        leadTime:       n.leadTime   ?? undefined,
        inventory:      n.inventory  ?? undefined,
        operators:      n.operators  ?? undefined,
      },
    }
  })
}

function edgeStyleFromCode(code: string | undefined): Partial<Edge> {
  switch (code) {
    case 'push':
      return {
        markerEnd: { type: MarkerType.ArrowClosed, width: 16, height: 16, color: 'hsl(var(--foreground))' },
        style: { stroke: 'hsl(var(--foreground))', strokeWidth: 2 },
      }
    case 'pull':
      return {
        markerEnd: { type: MarkerType.Arrow, width: 18, height: 18, color: 'hsl(var(--primary))' },
        style: { stroke: 'hsl(var(--primary))', strokeWidth: 2, strokeDasharray: '6 3' },
      }
    case 'info_flow':
      return {
        markerEnd: { type: MarkerType.ArrowClosed, width: 14, height: 14, color: 'hsl(var(--muted-foreground))' },
        style: { stroke: 'hsl(var(--muted-foreground))', strokeWidth: 1.5, strokeDasharray: '4 4' },
      }
    case 'manual_info':
      return {
        markerEnd: { type: MarkerType.Arrow, width: 14, height: 14, color: 'hsl(var(--muted-foreground))' },
        style: { stroke: 'hsl(var(--muted-foreground))', strokeWidth: 1.5, strokeDasharray: '2 2' },
      }
    default:
      return {
        markerEnd: { type: MarkerType.ArrowClosed, width: 14, height: 14 },
        style: { strokeWidth: 1.5 },
      }
  }
}

function dbEdgesToRF(dbEdges: DbEdge[], edgeTypes: VsmEdgeType[]): Edge[] {
  return dbEdges.map((e) => {
    const et = edgeTypes.find(t => t.id === e.edgeTypeId)
    return {
      id:     String(e.id),
      type:   'vsm',
      source: String(e.sourceId),
      target: String(e.targetId),
      label:  e.label ?? undefined,
      data:   { edgeTypeId: e.edgeTypeId, edgeTypeCode: et?.code },
      ...edgeStyleFromCode(et?.code),
    }
  })
}

function rfNodesToApi(rfNodes: Node<NodeData>[]) {
  return rfNodes.map((n) => ({
    nodeTypeId: n.data.nodeTypeId,
    label:      n.data.label,
    positionX:  Math.round(n.position.x),
    positionY:  Math.round(n.position.y),
    cycleTime:  n.data.cycleTime  ? n.data.cycleTime : undefined,
    leadTime:   n.data.leadTime   ? n.data.leadTime  : undefined,
    inventory:  n.data.inventory  ? n.data.inventory : undefined,
    // operators = 0 is a real value; only drop missing/non-numeric ones.
    operators:  typeof n.data.operators === 'number' && Number.isFinite(n.data.operators) ? n.data.operators : undefined,
  }))
}

function edgeTypeIdOf(e: Edge): number | undefined {
  const v = (e.data as Record<string, unknown> | undefined)?.edgeTypeId
  return typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : undefined
}

/** Canvas-wide flags that custom nodes/edges need (they get no extra props). */
const CanvasContext = createContext<{ readOnly: boolean; markDirty: () => void }>({
  readOnly: true,
  markDirty: () => {},
})

function rfEdgesToApi(rfEdges: Edge[], rfNodes: Node<NodeData>[]) {
  const nodeIdToIndex = new Map(rfNodes.map((n, i) => [n.id, i]))
  return rfEdges
    .map((e) => ({
      sourceIndex: nodeIdToIndex.get(e.source) ?? -1,
      targetIndex: nodeIdToIndex.get(e.target) ?? -1,
      edgeTypeId:  edgeTypeIdOf(e),
      label:       typeof e.label === 'string' ? e.label : undefined,
    }))
    .filter((e) => e.sourceIndex >= 0 && e.targetIndex >= 0)
}

// ─── Shape-aware VSM node ─────────────────────────────────────────────────────

const HANDLE_CLASS = '!bg-muted-foreground !border-border'

function NodeMetrics({ data }: { data: NodeData }) {
  const metrics = [
    data.cycleTime  ? `CT ${data.cycleTime}`  : null,
    data.leadTime   ? `LT ${data.leadTime}`   : null,
    data.inventory  ? `Inv ${data.inventory}` : null,
    data.operators  ? `Ops ${data.operators}` : null,
  ].filter(Boolean) as string[]
  if (!metrics.length) return null
  return (
    <div className="mt-1.5 flex flex-wrap gap-1">
      {metrics.map((m) => (
        <span key={m} className="rounded px-1 py-0.5 text-[9px] font-mono bg-muted text-muted-foreground">
          {m}
        </span>
      ))}
    </div>
  )
}

function VsmNode({ data, selected }: NodeProps<NodeData>) {
  const shape = data.nodeTypeShape ?? 'rect'
  const ring  = selected ? 'ring-1 ring-primary' : ''

  // ── rect (Process Step) ──────────────────────────────────────────────────────
  if (shape === 'rect') {
    return (
      <div className={`relative rounded-md border px-3 py-2 min-w-[120px] max-w-[200px] bg-card text-card-foreground shadow-sm ${selected ? 'border-primary' : 'border-border'} ${ring}`}>
        <Handle type="target" position={Position.Top}    className={HANDLE_CLASS} />
        <Handle type="target" position={Position.Left}   className={HANDLE_CLASS} />
        <div className="text-[10px] text-muted-foreground uppercase tracking-wide truncate mb-0.5">{String(data.nodeTypeLabel ?? "")}</div>
        <div className="text-sm font-semibold leading-tight truncate">{String(data.label ?? "")}</div>
        <NodeMetrics data={data} />
        <Handle type="source" position={Position.Bottom} className={HANDLE_CLASS} />
        <Handle type="source" position={Position.Right}  className={HANDLE_CLASS} />
      </div>
    )
  }

  // ── triangle (Inventory / Buffer) ────────────────────────────────────────────
  if (shape === 'triangle') {
    const stroke = selected ? 'hsl(var(--primary))' : 'hsl(var(--foreground))'
    return (
      <div className="relative flex flex-col items-center" style={{ minWidth: 110 }}>
        <Handle type="target" position={Position.Top}    className={HANDLE_CLASS} style={{ top: 4 }} />
        <Handle type="target" position={Position.Left}   className={HANDLE_CLASS} style={{ left: 20, top: '40%' }} />
        <svg width="90" height="72" viewBox="0 0 90 72" fill="none">
          <polygon
            points="45,4 86,68 4,68"
            fill="hsl(var(--card))"
            stroke={stroke}
            strokeWidth={selected ? 2 : 1.5}
          />
        </svg>
        <div className="text-[10px] text-muted-foreground uppercase tracking-wide text-center -mt-1">{String(data.nodeTypeLabel ?? "")}</div>
        <div className="text-xs font-semibold leading-tight text-center truncate max-w-[110px]">{String(data.label ?? "")}</div>
        <NodeMetrics data={data} />
        <Handle type="source" position={Position.Bottom} className={HANDLE_CLASS} style={{ bottom: 0 }} />
        <Handle type="source" position={Position.Right}  className={HANDLE_CLASS} style={{ right: 20, top: '40%' }} />
      </div>
    )
  }

  // ── external (Supplier / Customer — factory-outline box) ────────────────────
  if (shape === 'external') {
    return (
      <div className={`relative rounded border-2 px-3 py-2 min-w-[100px] max-w-[180px] bg-muted/30 text-card-foreground shadow-sm ${selected ? 'border-primary' : 'border-foreground'} ${ring}`}>
        <Handle type="target" position={Position.Top}    className={HANDLE_CLASS} />
        <Handle type="target" position={Position.Left}   className={HANDLE_CLASS} />
        <div className="text-[10px] text-muted-foreground uppercase tracking-wide truncate mb-0.5">{String(data.nodeTypeLabel ?? "")}</div>
        <div className="text-sm font-bold leading-tight truncate">{String(data.label ?? "")}</div>
        <Handle type="source" position={Position.Bottom} className={HANDLE_CLASS} />
        <Handle type="source" position={Position.Right}  className={HANDLE_CLASS} />
      </div>
    )
  }

  // ── burst (Kaizen Burst — starburst) ────────────────────────────────────────
  if (shape === 'burst') {
    const stroke = selected ? 'hsl(var(--primary))' : 'hsl(var(--destructive))'
    // 12-point starburst
    const pts: string[] = []
    for (let i = 0; i < 12; i++) {
      const outer = i % 2 === 0
      const r = outer ? 46 : 30
      const a = (i * 30 - 90) * (Math.PI / 180)
      pts.push(`${50 + r * Math.cos(a)},${50 + r * Math.sin(a)}`)
    }
    return (
      <div className="relative flex flex-col items-center" style={{ minWidth: 110 }}>
        <Handle type="target" position={Position.Top}    className={HANDLE_CLASS} style={{ top: 4 }} />
        <Handle type="target" position={Position.Left}   className={HANDLE_CLASS} style={{ left: 8, top: '40%' }} />
        <svg width="100" height="100" viewBox="0 0 100 100">
          <polygon
            points={pts.join(' ')}
            fill="hsl(var(--destructive) / 0.12)"
            stroke={stroke}
            strokeWidth={selected ? 2 : 1.5}
            strokeLinejoin="round"
          />
          <text x="50" y="54" textAnchor="middle" fontSize="9" fill={stroke} fontWeight="bold">
            {data.label || 'Kaizen'}
          </text>
        </svg>
        <div className="text-[10px] text-muted-foreground uppercase tracking-wide text-center -mt-1">{String(data.nodeTypeLabel ?? "")}</div>
        <Handle type="source" position={Position.Bottom} className={HANDLE_CLASS} style={{ bottom: 0 }} />
        <Handle type="source" position={Position.Right}  className={HANDLE_CLASS} style={{ right: 8, top: '40%' }} />
      </div>
    )
  }

  // ── databox (Data Box — table-style rect) ───────────────────────────────────
  if (shape === 'databox') {
    return (
      <div className={`relative border min-w-[130px] max-w-[200px] bg-card text-card-foreground shadow-sm overflow-hidden ${selected ? 'border-primary' : 'border-border'} ${ring}`}>
        <Handle type="target" position={Position.Top}    className={HANDLE_CLASS} />
        <Handle type="target" position={Position.Left}   className={HANDLE_CLASS} />
        {/* header row */}
        <div className="bg-muted/60 px-2 py-1 border-b border-border">
          <div className="text-[10px] text-muted-foreground uppercase tracking-wide">{String(data.nodeTypeLabel ?? "")}</div>
          <div className="text-xs font-semibold truncate">{String(data.label ?? "")}</div>
        </div>
        {/* data rows */}
        <div className="divide-y divide-border text-[10px] font-mono">
          {data.cycleTime  && <div className="flex justify-between px-2 py-0.5"><span className="text-muted-foreground">CT</span><span>{String(data.cycleTime ?? "")}</span></div>}
          {data.leadTime   && <div className="flex justify-between px-2 py-0.5"><span className="text-muted-foreground">LT</span><span>{String(data.leadTime ?? "")}</span></div>}
          {data.inventory  && <div className="flex justify-between px-2 py-0.5"><span className="text-muted-foreground">Inv</span><span>{String(data.inventory ?? "")}</span></div>}
          {data.operators  && <div className="flex justify-between px-2 py-0.5"><span className="text-muted-foreground">Ops</span><span>{String(data.operators ?? "")}</span></div>}
          {!data.cycleTime && !data.leadTime && !data.inventory && !data.operators && (
            <div className="px-2 py-1 text-muted-foreground italic">No data</div>
          )}
        </div>
        <Handle type="source" position={Position.Bottom} className={HANDLE_CLASS} />
        <Handle type="source" position={Position.Right}  className={HANDLE_CLASS} />
      </div>
    )
  }

  // ── timeline (Timeline — sawtooth bar) ──────────────────────────────────────
  if (shape === 'timeline') {
    const stroke = selected ? 'hsl(var(--primary))' : 'hsl(var(--foreground))'
    return (
      <div className="relative flex flex-col items-center" style={{ minWidth: 160 }}>
        <Handle type="target" position={Position.Left}  className={HANDLE_CLASS} style={{ left: 0, top: '50%' }} />
        <div className="text-[10px] text-muted-foreground uppercase tracking-wide mb-1">{String(data.nodeTypeLabel ?? "")}</div>
        <svg width="160" height="36" viewBox="0 0 160 36">
          {/* sawtooth wave */}
          <polyline
            points="0,18 20,6 40,30 60,6 80,30 100,6 120,30 140,6 160,18"
            fill="none"
            stroke={stroke}
            strokeWidth={selected ? 2 : 1.5}
            strokeLinejoin="round"
          />
        </svg>
        <div className="text-xs font-semibold leading-tight text-center truncate max-w-[160px]">{String(data.label ?? "")}</div>
        <NodeMetrics data={data} />
        <Handle type="source" position={Position.Right} className={HANDLE_CLASS} style={{ right: 0, top: '50%' }} />
      </div>
    )
  }

  // ── fallback: same as rect ───────────────────────────────────────────────────
  return (
    <div className={`relative rounded-md border px-3 py-2 min-w-[120px] max-w-[200px] bg-card text-card-foreground shadow-sm ${selected ? 'border-primary' : 'border-border'} ${ring}`}>
      <Handle type="target" position={Position.Top}    className={HANDLE_CLASS} />
      <Handle type="target" position={Position.Left}   className={HANDLE_CLASS} />
      <div className="text-[10px] text-muted-foreground uppercase tracking-wide truncate mb-0.5">{String(data.nodeTypeLabel ?? "")}</div>
      <div className="text-sm font-semibold leading-tight truncate">{String(data.label ?? "")}</div>
      <NodeMetrics data={data} />
      <Handle type="source" position={Position.Bottom} className={HANDLE_CLASS} />
      <Handle type="source" position={Position.Right}  className={HANDLE_CLASS} />
    </div>
  )
}

const NODE_TYPES = { vsm: VsmNode }
const EDGE_TYPES = { vsm: VsmEdge }

// ─── Custom edge with ✕ delete button ────────────────────────────────────────

function VsmEdge({
  id, sourceX, sourceY, targetX, targetY,
  sourcePosition, targetPosition,
  style, markerEnd,
}: EdgeProps) {
  const { setEdges } = useReactFlow()
  const { readOnly, markDirty } = useContext(CanvasContext)

  const [edgePath, labelX, labelY] = getBezierPath({
    sourceX, sourceY, sourcePosition,
    targetX, targetY, targetPosition,
  })

  const onDelete = (e: React.MouseEvent) => {
    e.stopPropagation()
    setEdges(eds => eds.filter(ed => ed.id !== id))
    markDirty()
  }

  return (
    <>
      <path
        d={edgePath}
        style={style}
        fill="none"
        className="react-flow__edge-path"
        markerEnd={markerEnd as string}
      />
      {!readOnly && <foreignObject
        x={labelX - 10}
        y={labelY - 10}
        width={20}
        height={20}
        requiredExtensions="http://www.w3.org/1999/xhtml"
      >
        <button
          onClick={onDelete}
          style={{
            width: '20px',
            height: '20px',
            borderRadius: '50%',
            background: 'hsl(var(--destructive))',
            color: 'hsl(var(--destructive-foreground))',
            border: 'none',
            fontSize: '12px',
            fontWeight: 'bold',
            cursor: 'pointer',
            padding: 0,
            lineHeight: '20px',
            textAlign: 'center',
            display: 'block',
          }}
          title="Delete link"
          aria-label="Delete link"
        >
          ✕
        </button>
      </foreignObject>}
    </>
  )
}

// ─── Node palette (left sidebar) ─────────────────────────────────────────────

// Tiny shape preview shown in palette
function ShapeThumb({ shape }: { shape: string }) {
  switch (shape) {
    case 'triangle':
      return (
        <svg width="18" height="15" viewBox="0 0 18 15" className="shrink-0 text-muted-foreground">
          <polygon points="9,1 17,14 1,14" fill="none" stroke="currentColor" strokeWidth="1.5" />
        </svg>
      )
    case 'external':
      return (
        <svg width="18" height="14" viewBox="0 0 18 14" className="shrink-0 text-muted-foreground">
          <rect x="1" y="1" width="16" height="12" fill="none" stroke="currentColor" strokeWidth="2" />
        </svg>
      )
    case 'burst':
      return (
        <svg width="16" height="16" viewBox="0 0 100 100" className="shrink-0 text-destructive">
          <polygon
            points="50,4 61,35 95,35 68,57 79,91 50,70 21,91 32,57 5,35 39,35"
            fill="none" stroke="currentColor" strokeWidth="6"
          />
        </svg>
      )
    case 'databox':
      return (
        <svg width="18" height="14" viewBox="0 0 18 14" className="shrink-0 text-muted-foreground">
          <rect x="1" y="1" width="16" height="12" fill="none" stroke="currentColor" strokeWidth="1.5" />
          <line x1="1" y1="5" x2="17" y2="5" stroke="currentColor" strokeWidth="1" />
          <line x1="1" y1="9" x2="17" y2="9" stroke="currentColor" strokeWidth="1" />
        </svg>
      )
    case 'timeline':
      return (
        <svg width="20" height="12" viewBox="0 0 20 12" className="shrink-0 text-muted-foreground">
          <polyline points="0,6 4,2 8,10 12,2 16,10 20,6" fill="none" stroke="currentColor" strokeWidth="1.5" />
        </svg>
      )
    default: // rect
      return (
        <svg width="18" height="14" viewBox="0 0 18 14" className="shrink-0 text-muted-foreground">
          <rect x="1" y="1" width="16" height="12" rx="2" fill="none" stroke="currentColor" strokeWidth="1.5" />
        </svg>
      )
  }
}

function NodePalette({
  nodeTypes,
  collapsed,
  onToggle,
}: {
  nodeTypes: VsmNodeType[]
  collapsed: boolean
  onToggle: () => void
}) {
  const onDragStart = (e: React.DragEvent, nt: VsmNodeType) => {
    e.dataTransfer.setData('application/vsm-node-type', JSON.stringify(nt))
    e.dataTransfer.effectAllowed = 'move'
  }

  return (
    <div
      className={[
        'flex flex-col shrink-0 border-r border-border bg-card transition-all duration-200 overflow-hidden',
        collapsed ? 'w-8' : 'w-48',
      ].join(' ')}
    >
      {/* Toggle button */}
      <button
        onClick={onToggle}
        className="flex items-center justify-center h-8 w-full border-b border-border hover:bg-accent/40 text-muted-foreground hover:text-foreground shrink-0"
        title={collapsed ? 'Expand palette' : 'Collapse palette'}
      >
        {collapsed ? <ChevronRight className="h-3.5 w-3.5" /> : <ChevronLeft className="h-3.5 w-3.5" />}
      </button>

      {!collapsed && (
        <div className="flex flex-col overflow-y-auto flex-1 p-2 gap-1">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground mb-1 px-1">
            Nodes
          </p>
          {nodeTypes.map((nt) => (
            <div
              key={String(nt.id ?? "")}
              draggable
              onDragStart={(e) => onDragStart(e, nt)}
              className="flex items-center gap-2 rounded border border-border bg-background px-2 py-1.5 text-xs font-medium cursor-grab active:cursor-grabbing hover:bg-accent/40 hover:border-primary/50 select-none"
              title={`Drag to add: ${nt.label}`}
            >
              <ShapeThumb shape={nt.shape} />
              <span className="truncate">{String(nt.label ?? "")}</span>
            </div>
          ))}
          <p className="text-[10px] text-muted-foreground mt-2 px-1 leading-relaxed">
            Drag onto canvas to add. Connect nodes to create edges.
          </p>
        </div>
      )}
    </div>
  )
}

// ─── Node property editor (right panel) ──────────────────────────────────────

function NodeEditor({
  node,
  onClose,
  onChange,
  onDelete,
}: {
  node: Node<NodeData>
  onClose: () => void
  onChange: (id: string, data: Partial<NodeData>) => void
  onDelete: (id: string) => void
}) {
  const d = node.data

  const set = (key: keyof NodeData, value: string | number | undefined) =>
    onChange(node.id, { [key]: value })

  return (
    <div className="w-64 shrink-0 border-l border-border bg-card flex flex-col overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-3 py-2 border-b border-border shrink-0">
        <span className="text-sm font-semibold truncate">{String(d.nodeTypeLabel ?? "")}</span>
        <Button variant="ghost" size="icon" className="h-6 w-6 shrink-0" onClick={onClose}>
          <X className="h-3.5 w-3.5" />
        </Button>
      </div>

      {/* Fields */}
      <div className="flex-1 overflow-y-auto p-3 space-y-3">
        <div className="space-y-1">
          <Label className="text-xs" htmlFor="vsm-node-label">Label *</Label>
          <Input
            id="vsm-node-label"
            value={d.label}
            onChange={(e) => set('label', e.target.value)}
            className="h-7 text-xs"
            placeholder="Node name"
          />
        </div>
        <div className="space-y-1">
          <Label className="text-xs" htmlFor="vsm-node-cycleTime">Cycle Time</Label>
          <Input
            id="vsm-node-cycleTime"
            value={d.cycleTime ?? ''}
            onChange={(e) => set('cycleTime', e.target.value || undefined)}
            className="h-7 text-xs"
            placeholder="e.g. 30s, 5m"
          />
        </div>
        <div className="space-y-1">
          <Label className="text-xs" htmlFor="vsm-node-leadTime">Lead Time</Label>
          <Input
            id="vsm-node-leadTime"
            value={d.leadTime ?? ''}
            onChange={(e) => set('leadTime', e.target.value || undefined)}
            className="h-7 text-xs"
            placeholder="e.g. 2d, 4h"
          />
        </div>
        <div className="space-y-1">
          <Label className="text-xs" htmlFor="vsm-node-inventory">Inventory</Label>
          <Input
            id="vsm-node-inventory"
            value={d.inventory ?? ''}
            onChange={(e) => set('inventory', e.target.value || undefined)}
            className="h-7 text-xs"
            placeholder="e.g. 50 units"
          />
        </div>
        <div className="space-y-1">
          <Label className="text-xs" htmlFor="vsm-node-operators">Operators</Label>
          <Input
            id="vsm-node-operators"
            type="number"
            min={0}
            value={d.operators ?? ''}
            onChange={(e) => {
              const n = e.target.value === '' ? NaN : Number(e.target.value)
              set('operators', Number.isFinite(n) ? n : undefined)
            }}
            className="h-7 text-xs"
            placeholder="Number of operators"
          />
        </div>
      </div>

      <div className="px-3 pb-3 space-y-2 shrink-0">
        <Button
          variant="destructive"
          size="sm"
          className="w-full h-7 text-xs gap-1.5"
          onClick={() => onDelete(node.id)}
        >
          <Trash2 className="h-3 w-3" />
          Delete node
        </Button>
        <p className="text-[10px] text-muted-foreground">
          Select a link then press <kbd className="rounded bg-muted px-1 font-mono">Del</kbd> or <kbd className="rounded bg-muted px-1 font-mono">⌫</kbd> to remove it.
        </p>
      </div>
    </div>
  )
}

// ─── Canvas view ──────────────────────────────────────────────────────────────

function MapCanvas({ id, title, onBack }: { id: number; title: string; onBack: () => void }) {
  const mapQ       = useQuery(() => api.vsm.get(id), [id])
  const nodeTypesQ = useQuery(() => api.lookups.vsmNodeTypes(), [])
  const edgeTypesQ = useQuery(() => api.lookups.vsmEdgeTypes(), [])
  const mapResponse       = mapQ.data
  const nodeTypesResponse = nodeTypesQ.data
  const edgeTypesResponse = edgeTypesQ.data
  const refetchMap        = mapQ.refetch
  const mapRecord = mapResponse ? unwrapRecord(mapResponse) : undefined
  // Optimistic concurrency is keyed on the MAP's updatedAt.
  const version = useRecordVersion(mapRecord)
  const { mutate: save, pending: saving, error: saveError } = useMutation(
    (payload: Record<string, unknown>) => api.vsm.saveCanvas(id, version.withVersion(payload)),
    { onError: version.onError },
  )

  const auth = useAuth()
  const authUser = auth.status === 'authenticated' ? auth.user : null
  const canWrite = authUser ? hasRole(authUser.roleCode, 'contributor') : false

  const nodeTypes: VsmNodeType[] = unwrapList(nodeTypesResponse).map((row) => ({
    id: Number(row.id ?? 0),
    code: String(row.code ?? ''),
    label: String(row.label ?? ''),
    icon: row.icon ? String(row.icon) : null,
    shape: String(row.shape ?? 'rect'),
    sortOrder: Number(row.sortOrder ?? 0),
  }))
  const edgeTypes: VsmEdgeType[] = unwrapList(edgeTypesResponse).map((row) => ({
    id: Number(row.id ?? 0),
    code: String(row.code ?? ''),
    label: String(row.label ?? ''),
    lineStyle: String(row.lineStyle ?? 'solid-arrow'),
    sortOrder: Number(row.sortOrder ?? 0),
  }))
  const mapData   = mapRecord && Object.keys(mapRecord).length > 0 ? mapRecord : null
  const readOnly  = !canWrite

  // Default edge type = push (first in list)

  // Initialise React Flow state from DB rows once loaded
  const [nodes, setNodes, onNodesChange] = useNodesState<NodeData>([])
  const [edges, setEdges, onEdgesChange] = useEdgesState([])
  const [dirty, setDirty]   = useState(false)
  const markDirty = useCallback(() => setDirty(true), [])
  const [paletteCollapsed, setPaletteCollapsed] = useState(false)
  const [selectedNode, setSelectedNode] = useState<Node<NodeData> | null>(null)
  const rfInstanceRef = useRef<ReactFlowInstance | null>(null)
  const initialised   = useRef(false)

  // Populate canvas once both API responses arrive
  useEffect(() => {
    if (initialised.current) return
    if (!mapData || nodeTypes.length === 0) return
    setNodes(dbNodesToRF((mapData?.nodes as DbNode[]) ?? [], nodeTypes))
    setEdges(dbEdgesToRF((mapData?.edges as DbEdge[]) ?? [], edgeTypes))
    initialised.current = true
  }, [mapData, nodeTypes, edgeTypes, setNodes, setEdges])

  // Warn before closing the tab with unsaved canvas edits.
  useEffect(() => {
    if (!dirty) return
    const onBeforeUnload = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = '' }
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, [dirty])

  function handleBack() {
    if (dirty && !window.confirm('Discard unsaved changes?')) return
    onBack()
  }

  // Only real edits mark the canvas dirty: selection and measuring changes
  // (and drag moves before the drop) do not.
  const handleNodesChange = useCallback((changes: NodeChange[]) => {
    onNodesChange(changes)
    if (changes.some(c => c.type === 'remove' || c.type === 'add' || (c.type === 'position' && c.dragging === false))) {
      setDirty(true)
    }
  }, [onNodesChange])

  const handleEdgesChange = useCallback((changes: EdgeChange[]) => {
    onEdgesChange(changes)
    if (changes.some(c => c.type === 'remove' || c.type === 'add')) setDirty(true)
  }, [onEdgesChange])

  // Keep selectedNode in sync if node data changes
  useEffect(() => {
    if (!selectedNode) return
    const updated = nodes.find(n => n.id === selectedNode.id)
    if (updated) setSelectedNode(updated)
  }, [nodes]) // eslint-disable-line react-hooks/exhaustive-deps

  const onConnect = useCallback((params: Connection) => {
    const et = edgeTypes[0]  // default to push arrow
    const styledEdge: Edge = {
      ...params,
      id: `e-${Date.now()}`,
      type: 'vsm',
      data: { edgeTypeId: et?.id, edgeTypeCode: et?.code },
      ...edgeStyleFromCode(et?.code),
    } as Edge
    setEdges(eds => [...eds, styledEdge])
    setDirty(true)
  }, [setEdges, edgeTypes])

  const onNodeClick: NodeMouseHandler = useCallback((_e, node) => {
    setSelectedNode(node as Node<NodeData>)
  }, [])

  const onPaneClick = useCallback(() => {
    setSelectedNode(null)
  }, [])

  const onNodeDataChange = useCallback((nodeId: string, data: Partial<NodeData>) => {
    setNodes(nds =>
      nds.map(n => n.id === nodeId ? { ...n, data: { ...n.data, ...data } } : n)
    )
    setDirty(true)
  }, [setNodes])

  const onNodeDelete = useCallback((nodeId: string) => {
    setNodes(nds => nds.filter(n => n.id !== nodeId))
    // also remove any edges attached to this node
    setEdges(eds => eds.filter(e => e.source !== nodeId && e.target !== nodeId))
    setSelectedNode(null)
    setDirty(true)
  }, [setNodes, setEdges])

  // Drag-drop from palette
  const onDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    e.dataTransfer.dropEffect = 'move'
  }, [])

  const onDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    const raw = e.dataTransfer.getData('application/vsm-node-type')
    if (!raw || !rfInstanceRef.current) return
    const nt: VsmNodeType = JSON.parse(raw)
    const position = rfInstanceRef.current.screenToFlowPosition({ x: e.clientX, y: e.clientY })
    const newNode: Node<NodeData> = {
      id:   `new-${Date.now()}`,
      type: 'vsm',
      position,
      data: {
        label:          nt.label,
        nodeTypeId:     nt.id,
        nodeTypeCode:   nt.code,
        nodeTypeLabel:  nt.label,
        nodeTypeShape:  nt.shape,
      },
    }
    setNodes(nds => [...nds, newNode])
    setSelectedNode(newNode)
    setDirty(true)
  }, [setNodes])

  const handleSave = async () => {
    if (readOnly) return
    const payload = {
      nodes: rfNodesToApi(nodes),
      edges: rfEdgesToApi(edges, nodes),
    }
    const result = await save(payload)
    if (!result) return
    setDirty(false)
    // The canvas response carries nodes/edges only; when it has no fresh
    // map updatedAt, reload the map so the next save sends the new version.
    const next = version.accept(result)
    if (typeof next.updatedAt !== 'string' || !next.updatedAt) await refetchMap()
  }

  const lookupError = [mapQ, nodeTypesQ, edgeTypesQ].find(q => q.status === 'error')?.error
  const loading = !lookupError && (!mapData || nodeTypes.length === 0)

  return (
    <div className="flex flex-col h-[calc(100vh-4rem)]">
      {/* Toolbar */}
      <div className="flex items-center gap-3 px-4 py-2 border-b border-border bg-card shrink-0">
        <Button variant="ghost" size="sm" onClick={handleBack} className="gap-1.5 text-foreground">
          <ArrowLeft className="h-4 w-4" />Back
        </Button>
        <div className="h-4 w-px bg-border" />
        <span className="text-sm font-semibold flex-1 truncate">{title}</span>
        {dirty && <span className="text-xs text-muted-foreground">Unsaved changes</span>}
        {saveError && <span role="alert" className="text-xs text-destructive">Save failed: {saveError}</span>}
        {canWrite && (
          <Button size="sm" onClick={handleSave} disabled={!dirty || saving}>
            <Save className="h-3.5 w-3.5" />
            {saving ? 'Saving…' : 'Save'}
          </Button>
        )}
      </div>

      {version.stale && (
        <div className="px-4 pt-3">
          <StaleWriteBanner stale={version.stale} onReload={async () => {
            if (dirty && !window.confirm('Discard unsaved changes?')) return
            initialised.current = false
            setSelectedNode(null)
            setDirty(false)
            await refetchMap()
          }} noun="value stream map" />
        </div>
      )}

      {lookupError ? (
        <div className="flex-1 flex items-center justify-center text-sm text-destructive">
          Could not load the canvas: {lookupError}
        </div>
      ) : loading ? (
        <div className="flex-1 flex items-center justify-center text-sm text-muted-foreground">
          Loading canvas…
        </div>
      ) : (
        /* Canvas row: palette | flow | editor */
        <div className="flex flex-1 overflow-hidden">
          {canWrite && (
            <NodePalette
              nodeTypes={nodeTypes}
              collapsed={paletteCollapsed}
              onToggle={() => setPaletteCollapsed(v => !v)}
            />
          )}

          {/* React Flow */}
          <CanvasContext.Provider value={{ readOnly, markDirty }}>
          <div className="flex-1 relative" onDragOver={readOnly ? undefined : onDragOver} onDrop={readOnly ? undefined : onDrop}>
            <ReactFlow
              nodes={nodes}
              edges={edges}
              nodeTypes={NODE_TYPES}
              edgeTypes={EDGE_TYPES}
              onNodesChange={handleNodesChange}
              onEdgesChange={handleEdgesChange}
              onConnect={readOnly ? undefined : onConnect}
              onNodeClick={readOnly ? undefined : onNodeClick}
              onPaneClick={onPaneClick}
              onInit={(instance) => { rfInstanceRef.current = instance }}
              fitView
              nodesDraggable={!readOnly}
              nodesConnectable={!readOnly}
              elementsSelectable={!readOnly}
              edgesUpdatable={!readOnly}
              deleteKeyCode={readOnly ? null : ['Delete', 'Backspace']}
            >
              <Background color="hsl(var(--flow-bg-dots))" gap={16} />
              <Controls showInteractive={!readOnly} />
              <MiniMap
                nodeColor={() => 'hsl(var(--muted))'}
                maskColor="hsl(var(--background) / 0.7)"
              />
            </ReactFlow>
          </div>
          </CanvasContext.Provider>

          {/* Node property editor */}
          {!readOnly && selectedNode && (
            <NodeEditor
              node={selectedNode}
              onClose={() => setSelectedNode(null)}
              onChange={onNodeDataChange}
              onDelete={onNodeDelete}
            />
          )}
        </div>
      )}
    </div>
  )
}

// ─── Map list view ────────────────────────────────────────────────────────────

function MapList({ onSelect }: { onSelect: (id: number, title: string) => void }) {
  const { status, data } = useQuery(() => listAllVsmMaps(), [])
  const rows: Record<string, unknown>[] = unwrapList(data)

  const auth = useAuth()
  const authUser = auth.status === 'authenticated' ? auth.user : null
  const canWrite = authUser ? hasRole(authUser.roleCode, 'contributor') : false

  return (
    <div className="space-y-6">
      <PageHeader
        title="Value Stream Maps"
        description="Visualise and optimise end-to-end value streams across your processes."
        action={canWrite ? (
          <Button asChild size="sm">
            <Link to="/vsm/new"><PlusCircle className="mr-2 h-4 w-4" />New Map</Link>
          </Button>
        ) : undefined}
      />

      {status === 'error' && <p className="text-sm text-destructive">Failed to load.</p>}
      {status === 'loading' || status === 'idle' ? (
        <div className="py-20 text-center text-sm text-muted-foreground">Loading…</div>
      ) : status === 'error' ? null : rows.length === 0 ? (
        <EmptyState
          icon={GitBranch}
          title="No value stream maps"
          description="Create your first VSM to visualise flow and identify waste in your process."
          action={canWrite ? (
            <Button asChild size="sm">
              <Link to="/vsm/new"><PlusCircle className="mr-2 h-4 w-4" />New Map</Link>
            </Button>
          ) : undefined}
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
              {rows.map((row: Record<string, unknown>) => (
                <TableRow
                  key={String(row.id ?? "")}
                  className="hover:bg-accent/30 cursor-pointer"
                  onClick={() => onSelect(row.id as number, row.name as string)}
                >
                  <TableCell className="font-medium">{String(row.name ?? "")}</TableCell>
                  <TableCell>
                    <Badge variant="outline" className="text-xs capitalize">
                      {String(row.mapStateCode ?? '—')}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-foreground text-sm">{fmtDate(String(row.updatedAt ?? ""))}</TableCell>
                  <TableCell>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7"
                          onClick={e => e.stopPropagation()}
                        >
                          <MoreHorizontal className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onClick={() => onSelect(row.id as number, row.name as string)}>
                          Open Canvas
                        </DropdownMenuItem>
                        {canWrite && (
                          <DropdownMenuItem asChild>
                            <Link to={`/vsm/${row.id}/edit`}>Edit Details</Link>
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

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function VsmPage() {
  const [selected, setSelected] = useState<{ id: number; title: string } | null>(null)

  if (selected) {
    return <MapCanvas id={selected.id} title={selected.title} onBack={() => setSelected(null)} />
  }

  return <MapList onSelect={(id, title) => setSelected({ id, title })} />
}
