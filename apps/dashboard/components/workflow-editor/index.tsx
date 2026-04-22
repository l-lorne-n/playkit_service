"use client"

import { useCallback, useRef, useEffect, useState } from "react"
import {
  ReactFlow,
  Background,
  Controls,
  MiniMap,
  addEdge,
  applyNodeChanges,
  applyEdgeChanges,
  useReactFlow,
  type Connection,
  type Edge,
  type NodeTypes,
  type EdgeTypes,
  type OnConnect,
  type OnConnectEnd,
  ReactFlowProvider,
} from "@xyflow/react"
import "@xyflow/react/dist/style.css"
import { useAtom, useAtomValue, useSetAtom } from "jotai"
import {
  nodesAtom,
  edgesAtom,
  selectedNodeIdAtom,
  isDirtyAtom,
  pushHistoryAtom,
  undoAtom,
  redoAtom,
  canUndoAtom,
  canRedoAtom,
} from "@/lib/microbackend/editor/atoms"
import { NODE_DEFINITIONS, NODE_CATEGORIES } from "@/lib/microbackend/plugins/registry"
import { WorkflowNode } from "./workflow-node"
import { NodePanel } from "./node-panel"
import { NodeToolbar } from "./node-toolbar"
import { AnimatedEdge } from "./custom-edge"
import { Button } from "@/components/ui/button"
import { Save, Play, ArrowLeft, Undo2, Redo2 } from "lucide-react"
import type { NodeType } from "@/lib/microbackend/types"
import { toast } from "sonner"
import { useTranslations } from "next-intl"

// Register all node types as the same component
const nodeTypes: NodeTypes = {
  start: WorkflowNode,
  'document-query': WorkflowNode,
  'document-write': WorkflowNode,
  'blob-upload': WorkflowNode,
  'blob-read': WorkflowNode,
  'ai-chat': WorkflowNode,
  'ai-image': WorkflowNode,
  'ai-3d': WorkflowNode,
  'ai-transcribe': WorkflowNode,
  billing: WorkflowNode,
  'http-request': WorkflowNode,
  random: WorkflowNode,
  math: WorkflowNode,
  array: WorkflowNode,
  condition: WorkflowNode,
  transform: WorkflowNode,
  end: WorkflowNode,
} as unknown as NodeTypes

const edgeTypes: EdgeTypes = {
  animated: AnimatedEdge,
} as unknown as EdgeTypes

interface WorkflowEditorProps {
  workflowId: string
  workflowName: string
  onSave: (nodes: unknown[], edges: unknown[]) => Promise<void>
  onTest: (inputs: Record<string, unknown>) => Promise<unknown>
  onBack: () => void
}

function WorkflowEditorInner({ workflowId, workflowName, onSave, onTest, onBack }: WorkflowEditorProps) {
  const t = useTranslations("dashboard.workflowEditor")
  const [nodes, setNodes] = useAtom(nodesAtom)
  const [edges, setEdges] = useAtom(edgesAtom)
  const [selectedNodeId, setSelectedNodeId] = useAtom(selectedNodeIdAtom)
  const [isDirty, setDirty] = useAtom(isDirtyAtom)
  const pushHistory = useSetAtom(pushHistoryAtom)
  const undo = useSetAtom(undoAtom)
  const redo = useSetAtom(redoAtom)
  const canUndo = useAtomValue(canUndoAtom)
  const canRedo = useAtomValue(canRedoAtom)
  const reactFlowWrapper = useRef<HTMLDivElement>(null)
  const { screenToFlowPosition } = useReactFlow()
  const connectingFromRef = useRef<{ nodeId: string; handleType: string } | null>(null)
  const justOpenedDropMenuRef = useRef(false)
  const [dropMenu, setDropMenu] = useState<{
    x: number
    y: number
    flowPosition: { x: number; y: number }
    from: { nodeId: string; handleType: string }
  } | null>(null)

  // ---- Keyboard shortcuts: Ctrl+Z, Ctrl+Shift+Z ----
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'z' && !e.shiftKey) {
        e.preventDefault()
        undo()
      }
      if ((e.ctrlKey || e.metaKey) && (e.key === 'Z' || (e.key === 'z' && e.shiftKey))) {
        e.preventDefault()
        redo()
      }
      if ((e.ctrlKey || e.metaKey) && e.key === 's') {
        e.preventDefault()
        if (isDirty) handleSave()
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [undo, redo, isDirty]) // eslint-disable-line react-hooks/exhaustive-deps

  // ---- Node/edge change handlers ----
  const onNodesChange = useCallback((changes: any) => {
    // Prevent deleting the Start node
    const filtered = changes.filter((c: any) => {
      if (c.type === 'remove') {
        const node = nodes.find((n: any) => n.id === c.id)
        if (node?.type === 'start') {
          toast.error(t('cannotDeleteStart'))
          return false
        }
      }
      return true
    })
    if (filtered.length === 0) return

    const hasStructural = filtered.some((c: any) =>
      c.type === 'remove' || c.type === 'add'
    )
    if (hasStructural) pushHistory()
    setNodes((nds: any) => applyNodeChanges(filtered, nds))
    const hasMutation = filtered.some((c: any) => c.type !== 'select')
    if (hasMutation) setDirty(true)
  }, [nodes, setNodes, setDirty, pushHistory])

  const onEdgesChange = useCallback((changes: any) => {
    const hasStructural = changes.some((c: any) => c.type === 'remove' || c.type === 'add')
    if (hasStructural) pushHistory()
    setEdges((eds: any) => applyEdgeChanges(changes, eds))
    setDirty(true)
  }, [setEdges, setDirty, pushHistory])

  // ---- Connection handling with validation ----
  const onConnect: OnConnect = useCallback(
    (connection: Connection) => {
      if (!connection.source || !connection.target) return
      // Block self-connections
      if (connection.source === connection.target) return
      // Block duplicate edges
      const isDuplicate = edges.some(e =>
        e.source === connection.source &&
        e.target === connection.target &&
        e.sourceHandle === connection.sourceHandle &&
        e.targetHandle === connection.targetHandle
      )
      if (isDuplicate) return
      // Block connecting TO start or FROM end
      const sourceNode = nodes.find(n => n.id === connection.source)
      const targetNode = nodes.find(n => n.id === connection.target)
      if (targetNode?.type === 'start' || sourceNode?.type === 'end') return

      // Block connections that would create a cycle
      // Check: is there already a path from target → source? If so, adding source → target creates a cycle.
      const adj = new Map<string, string[]>()
      for (const e of edges) {
        if (!adj.has(e.source)) adj.set(e.source, [])
        adj.get(e.source)!.push(e.target)
      }
      const visited = new Set<string>()
      const stack = [connection.target]
      while (stack.length > 0) {
        const id = stack.pop()!
        if (id === connection.source) {
          toast.error(t('cycleError'))
          return
        }
        if (visited.has(id)) continue
        visited.add(id)
        for (const next of adj.get(id) ?? []) stack.push(next)
      }

      pushHistory()
      setEdges((eds) => addEdge({
        ...connection,
        id: `${connection.source}-${connection.sourceHandle ?? 'src'}-${connection.target}-${connection.targetHandle ?? 'tgt'}`,
        type: 'animated',
      } as Edge, eds))
      setDirty(true)
    },
    [edges, nodes, setEdges, setDirty, pushHistory]
  )

  // ---- Track connection start for drag-to-empty-canvas ----
  const onConnectStart = useCallback((_: any, params: any) => {
    connectingFromRef.current = {
      nodeId: params.nodeId,
      handleType: params.handleType,
    }
  }, [])

  // ---- Drag-from-handle to empty canvas shows node picker ----
  const onConnectEnd: OnConnectEnd = useCallback((event: any) => {
    const from = connectingFromRef.current
    connectingFromRef.current = null
    if (!from) return

    // Check if released on a node or handle (then onConnect handled it)
    const target = ('changedTouches' in event)
      ? document.elementFromPoint(event.changedTouches[0].clientX, event.changedTouches[0].clientY)
      : (event.target as Element)
    if (target?.closest('.react-flow__node') || target?.closest('.react-flow__handle')) return

    // Released on empty canvas — show node picker popover
    const clientX = 'changedTouches' in event ? event.changedTouches[0].clientX : event.clientX
    const clientY = 'changedTouches' in event ? event.changedTouches[0].clientY : event.clientY
    const flowPosition = screenToFlowPosition({ x: clientX, y: clientY })

    justOpenedDropMenuRef.current = true
    setDropMenu({ x: clientX, y: clientY, flowPosition, from })
  }, [screenToFlowPosition])

  const handleDropMenuSelect = useCallback((nodeType: NodeType) => {
    if (!dropMenu) return

    const { flowPosition, from } = dropMenu
    const def = NODE_DEFINITIONS[nodeType]
    const id = `${nodeType}-${Date.now()}`

    pushHistory()

    const newNode = {
      id,
      type: nodeType,
      data: { label: def.label, config: {} },
      position: flowPosition,
    }
    setNodes((nds) => [...nds, newNode])

    // Create connecting edge
    const isFromSource = from.handleType === 'source'
    const newEdge: Edge = {
      id: `${isFromSource ? from.nodeId : id}-src-${isFromSource ? id : from.nodeId}-tgt`,
      source: isFromSource ? from.nodeId : id,
      target: isFromSource ? id : from.nodeId,
      type: 'animated',
    }
    setEdges((eds) => addEdge(newEdge, eds))
    setSelectedNodeId(id)
    setDirty(true)
    setDropMenu(null)
  }, [dropMenu, setNodes, setEdges, setSelectedNodeId, setDirty, pushHistory])

  // ---- Insert node on edge (called from CustomEdge) ----
  const handleInsertNodeOnEdge = useCallback((nodeType: NodeType, sourceId: string, targetId: string) => {
    pushHistory()

    const def = NODE_DEFINITIONS[nodeType]
    const sourceNode = nodes.find(n => n.id === sourceId)
    const targetNode = nodes.find(n => n.id === targetId)
    if (!sourceNode || !targetNode) return

    // Position: midpoint between source and target
    const midX = (sourceNode.position.x + targetNode.position.x) / 2
    const midY = (sourceNode.position.y + targetNode.position.y) / 2

    const newId = `${nodeType}-${Date.now()}`
    const newNode = {
      id: newId,
      type: nodeType,
      data: { label: def.label, config: {} },
      position: { x: midX, y: midY },
    }

    // Remove old edge, add two new ones
    setNodes((nds) => [...nds, newNode])
    setEdges((eds) => {
      const filtered = eds.filter(e => !(e.source === sourceId && e.target === targetId))
      return [
        ...filtered,
        { id: `${sourceId}-src-${newId}-tgt`, source: sourceId, target: newId, type: 'animated' },
        { id: `${newId}-src-${targetId}-tgt`, source: newId, target: targetId, type: 'animated' },
      ]
    })
    setSelectedNodeId(newId)
    setDirty(true)
  }, [nodes, setNodes, setEdges, setSelectedNodeId, setDirty, pushHistory])

  // Inject callback into edge data
  const edgesWithCallbacks = edges.map(e => ({
    ...e,
    data: { ...e.data, onInsertNode: handleInsertNodeOnEdge },
  }))

  const onNodeClick = useCallback((_: React.MouseEvent, node: any) => {
    setSelectedNodeId(node.id)
  }, [setSelectedNodeId])

  const onPaneClick = useCallback(() => {
    setSelectedNodeId(null)
    // Skip clearing drop menu if it was just opened by onConnectEnd
    if (justOpenedDropMenuRef.current) {
      justOpenedDropMenuRef.current = false
      return
    }
    setDropMenu(null)
  }, [setSelectedNodeId])

  // ---- Add node with smart positioning ----
  const handleAddNode = useCallback((type: NodeType) => {
    const wrapper = document.querySelector('.react-flow')
    if (!wrapper) return

    const rect = wrapper.getBoundingClientRect()
    const centerX = rect.left + rect.width / 2
    const centerY = rect.top + rect.height / 2
    let position = screenToFlowPosition({ x: centerX, y: centerY })

    // Collision avoidance: nudge if overlapping
    const threshold = 40
    let attempts = 0
    while (attempts < 20) {
      const overlap = nodes.some(n =>
        Math.abs(n.position.x - position.x) < threshold &&
        Math.abs(n.position.y - position.y) < threshold
      )
      if (!overlap) break
      position = { x: position.x + 20, y: position.y + 20 }
      attempts++
    }

    const def = NODE_DEFINITIONS[type]
    const id = `${type}-${Date.now()}`
    const newNode = {
      id,
      type,
      data: { label: def.label, config: {} },
      position,
    }

    pushHistory()
    setNodes((nds) => [...nds, newNode])
    setDirty(true)
    setSelectedNodeId(id)
  }, [nodes, screenToFlowPosition, setNodes, setDirty, setSelectedNodeId, pushHistory])

  // ---- Pre-run validation ----
  const validateWorkflow = useCallback((): string[] => {
    const issues: string[] = []
    const startNode = nodes.find(n => n.type === 'start')
    const endNodes = nodes.filter(n => n.type === 'end')
    if (!startNode) issues.push('Missing Start node')
    if (endNodes.length === 0) issues.push('Missing End node')

    for (const node of nodes) {
      if (node.type === 'start') continue
      const hasIncoming = edges.some(e => e.target === node.id)
      if (!hasIncoming) {
        const label = (node.data?.label as string) || node.type
        issues.push(`"${label}" has no incoming connection`)
      }
    }

    for (const node of nodes) {
      if (node.type === 'start' || node.type === 'end' || node.type === 'condition' || node.type === 'transform') continue
      const hasOutgoing = edges.some(e => e.source === node.id)
      if (!hasOutgoing) {
        const label = (node.data?.label as string) || node.type
        issues.push(`"${label}" has no outgoing connection`)
      }
    }

    // Cycle detection (Kahn's algorithm)
    if (nodes.length > 0 && edges.length > 0) {
      const inDeg = new Map<string, number>()
      for (const n of nodes) inDeg.set(n.id, 0)
      for (const e of edges) inDeg.set(e.target, (inDeg.get(e.target) ?? 0) + 1)
      const queue = [...inDeg.entries()].filter(([, d]) => d === 0).map(([id]) => id)
      let visited = 0
      const adj = new Map<string, string[]>()
      for (const e of edges) {
        if (!adj.has(e.source)) adj.set(e.source, [])
        adj.get(e.source)!.push(e.target)
      }
      while (queue.length > 0) {
        const id = queue.shift()!
        visited++
        for (const next of adj.get(id) ?? []) {
          const d = (inDeg.get(next) ?? 1) - 1
          inDeg.set(next, d)
          if (d === 0) queue.push(next)
        }
      }
      if (visited < nodes.length) {
        issues.push('Workflow contains a cycle — connections must not form loops')
      }
    }

    return issues
  }, [nodes, edges])

  const handleSave = useCallback(async () => {
    await onSave(nodes, edges)
    setDirty(false)
  }, [nodes, edges, onSave, setDirty])

  const handleTest = useCallback(async () => {
    const issues = validateWorkflow()
    if (issues.length > 0) {
      toast.error(t('hasIssues'), {
        description: issues.join('\n'),
        duration: 5000,
      })
      return
    }
    await onTest({})
  }, [validateWorkflow, onTest])

  return (
    <div className="h-full flex flex-col">
      {/* Top bar */}
      <div className="flex items-center justify-between border-b px-4 py-2 bg-card">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={onBack}>
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <span className="font-medium">{workflowName}</span>
          {isDirty && <span className="text-xs text-muted-foreground">{t('unsaved')}</span>}
        </div>
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => undo()} disabled={!canUndo} title={t('undoTooltip')}>
            <Undo2 className="h-3.5 w-3.5" />
          </Button>
          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => redo()} disabled={!canRedo} title={t('redoTooltip')}>
            <Redo2 className="h-3.5 w-3.5" />
          </Button>
          <div className="w-px h-5 bg-border mx-1" />
          <Button variant="outline" size="sm" onClick={handleSave} disabled={!isDirty}>
            <Save className="h-3.5 w-3.5 mr-1" /> {t('save')}
          </Button>
          <Button variant="default" size="sm" onClick={handleTest}>
            <Play className="h-3.5 w-3.5 mr-1" /> {t('test')}
          </Button>
        </div>
      </div>

      <div className="flex flex-1 overflow-hidden">
        {/* Node toolbar (left) */}
        <NodeToolbar onAddNode={handleAddNode} />

        {/* Canvas */}
        <div className="flex-1 relative" ref={reactFlowWrapper}>
          <ReactFlow
            nodes={nodes}
            edges={edgesWithCallbacks}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onConnect={onConnect}
            onConnectStart={onConnectStart}
            onConnectEnd={onConnectEnd}
            onNodeClick={onNodeClick}
            onPaneClick={onPaneClick}
            nodeTypes={nodeTypes}
            edgeTypes={edgeTypes}
            defaultEdgeOptions={{ type: 'animated' }}
            fitView
            deleteKeyCode="Delete"
            className="bg-background workflow-canvas"
            snapToGrid
            snapGrid={[16, 16]}
          >
            <Background gap={16} size={1} />
            <Controls />
            <MiniMap
              nodeStrokeWidth={3}
              className="!bg-muted"
            />
          </ReactFlow>

          {/* Backdrop to dismiss drop menu on click outside */}
          {dropMenu && (
            <div
              className="fixed inset-0 z-40"
              onClick={() => setDropMenu(null)}
            />
          )}

          {/* Drop menu: pick node type after dragging from handle to canvas */}
          {dropMenu && (
            <div
              className="fixed z-50 bg-popover border rounded-lg shadow-lg p-1 w-48 max-h-64 overflow-y-auto"
              style={{ left: dropMenu.x, top: dropMenu.y }}
            >
              {NODE_CATEGORIES.map(cat => (
                <div key={cat.key}>
                  <div className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider px-2 pt-2 pb-1">
                    {cat.label}
                  </div>
                  {cat.types.map(type => {
                    const def = NODE_DEFINITIONS[type as NodeType]
                    if (!def) return null
                    const Icon = def.icon
                    return (
                      <button
                        key={type}
                        className="flex items-center gap-2 w-full px-2 py-1.5 text-xs rounded-sm hover:bg-accent text-left"
                        onClick={() => handleDropMenuSelect(type as NodeType)}
                      >
                        <div
                          className="w-4 h-4 rounded flex items-center justify-center shrink-0"
                          style={{ backgroundColor: `${def.color}20`, color: def.color }}
                        >
                          <Icon className="w-2.5 h-2.5" />
                        </div>
                        {def.label}
                      </button>
                    )
                  })}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Config panel (right) */}
        <NodePanel />
      </div>

      {/* CSS for animated edges + cursor fix */}
      <style>{`
        @keyframes dashdraw {
          from { stroke-dashoffset: 9; }
          to { stroke-dashoffset: 0; }
        }
        .workflow-canvas .react-flow__pane {
          cursor: grab !important;
        }
        .workflow-canvas .react-flow__pane:active {
          cursor: grabbing !important;
        }
        .workflow-canvas .react-flow__node {
          cursor: pointer !important;
        }
        .workflow-canvas .react-flow__handle {
          cursor: crosshair !important;
        }
        .workflow-canvas .react-flow__edgelabel-renderer {
          cursor: default !important;
        }
        .workflow-canvas.connecting .react-flow__pane {
          cursor: crosshair !important;
        }
      `}</style>
    </div>
  )
}

export function WorkflowEditor(props: WorkflowEditorProps) {
  return (
    <ReactFlowProvider>
      <WorkflowEditorInner {...props} />
    </ReactFlowProvider>
  )
}
