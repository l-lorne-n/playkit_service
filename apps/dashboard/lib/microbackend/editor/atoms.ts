import { atom } from 'jotai'
import type { Node, Edge } from '@xyflow/react'

// ============================================================
// Workflow editor state (Jotai atoms)
// ============================================================

/** Current workflow metadata */
export const workflowIdAtom = atom<string | null>(null)
export const workflowNameAtom = atom<string>('')
export const workflowSlugAtom = atom<string>('')
export const workflowStatusAtom = atom<'draft' | 'published' | 'archived'>('draft')

/** React Flow nodes and edges */
export const nodesAtom = atom<Node[]>([])
export const edgesAtom = atom<Edge[]>([])

/** Currently selected node for the config panel */
export const selectedNodeIdAtom = atom<string | null>(null)

/** Derived: selected node object */
export const selectedNodeAtom = atom((get) => {
  const nodeId = get(selectedNodeIdAtom)
  if (!nodeId) return null
  return get(nodesAtom).find(n => n.id === nodeId) ?? null
})

/** Editor dirty state */
export const isDirtyAtom = atom(false)

/** Editor saving state */
export const isSavingAtom = atom(false)

// ============================================================
// Undo / Redo (jotai-native, inspired by workflow-builder-template)
// ============================================================

interface HistoryState {
  nodes: Node[]
  edges: Edge[]
}

const MAX_HISTORY = 50

export const historyAtom = atom<HistoryState[]>([])
export const futureAtom = atom<HistoryState[]>([])

/** Push current state to history (call before mutating nodes/edges) */
export const pushHistoryAtom = atom(null, (get, set) => {
  const nodes = get(nodesAtom)
  const edges = get(edgesAtom)
  const history = get(historyAtom)
  const newHistory = [...history, { nodes, edges }]
  if (newHistory.length > MAX_HISTORY) newHistory.shift()
  set(historyAtom, newHistory)
  // Clear redo stack on new action
  set(futureAtom, [])
})

/** Undo */
export const undoAtom = atom(null, (get, set) => {
  const history = get(historyAtom)
  if (history.length === 0) return
  // Save current to future
  const current: HistoryState = { nodes: get(nodesAtom), edges: get(edgesAtom) }
  set(futureAtom, [...get(futureAtom), current])
  // Pop last history
  const newHistory = [...history]
  const prev = newHistory.pop()!
  set(historyAtom, newHistory)
  set(nodesAtom, prev.nodes)
  set(edgesAtom, prev.edges)
  set(isDirtyAtom, true)
})

/** Redo */
export const redoAtom = atom(null, (get, set) => {
  const future = get(futureAtom)
  if (future.length === 0) return
  // Save current to history
  const current: HistoryState = { nodes: get(nodesAtom), edges: get(edgesAtom) }
  set(historyAtom, [...get(historyAtom), current])
  // Pop last future
  const newFuture = [...future]
  const next = newFuture.pop()!
  set(futureAtom, newFuture)
  set(nodesAtom, next.nodes)
  set(edgesAtom, next.edges)
  set(isDirtyAtom, true)
})

export const canUndoAtom = atom((get) => get(historyAtom).length > 0)
export const canRedoAtom = atom((get) => get(futureAtom).length > 0)

// ============================================================
// Candidate node (ghost placement from toolbar)
// ============================================================

export const candidateNodeTypeAtom = atom<string | null>(null)
