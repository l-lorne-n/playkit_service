/**
 * Workflow Definition Validation
 *
 * Validates workflow definitions before saving to prevent
 * malformed or malicious definitions from being stored.
 * Includes structural checks, node type validation, and cycle detection.
 */

import type { NodeType } from "../types"

// ---- Constants ----

const MAX_NODES = 50
const MAX_EDGES = 100

const VALID_NODE_TYPES: Set<string> = new Set<NodeType>([
  'start', 'document-query', 'document-write', 'blob-upload', 'blob-read',
  'ai-chat', 'ai-image', 'ai-3d', 'ai-transcribe',
  'billing', 'http-request', 'random', 'math', 'array',
  'condition', 'transform', 'end',
])

// ---- Types ----

interface ValidationNode {
  id: string
  type: string
  data?: unknown
  position?: { x: number; y: number }
}

interface ValidationEdge {
  id: string
  source: string
  target: string
  sourceHandle?: string
}

interface ValidationResult {
  valid: boolean
  errors: string[]
}

// ---- Validation ----

export function validateWorkflowDefinition(definition: unknown): ValidationResult {
  const errors: string[] = []

  // Basic structure check
  if (!definition || typeof definition !== 'object') {
    return { valid: false, errors: ['Definition must be an object'] }
  }

  const def = definition as Record<string, unknown>

  if (!Array.isArray(def.nodes)) {
    return { valid: false, errors: ['Definition must have a "nodes" array'] }
  }
  if (!Array.isArray(def.edges)) {
    return { valid: false, errors: ['Definition must have an "edges" array'] }
  }

  const nodes = def.nodes as ValidationNode[]
  const edges = def.edges as ValidationEdge[]

  // Size limits
  if (nodes.length > MAX_NODES) {
    errors.push(`Too many nodes: ${nodes.length} exceeds maximum ${MAX_NODES}`)
  }
  if (edges.length > MAX_EDGES) {
    errors.push(`Too many edges: ${edges.length} exceeds maximum ${MAX_EDGES}`)
  }

  // Validate each node
  const nodeIds = new Set<string>()
  let startCount = 0

  for (const node of nodes) {
    if (!node.id || typeof node.id !== 'string') {
      errors.push('Each node must have a string "id"')
      continue
    }

    if (nodeIds.has(node.id)) {
      errors.push(`Duplicate node id: "${node.id}"`)
    }
    nodeIds.add(node.id)

    if (!node.type || !VALID_NODE_TYPES.has(node.type)) {
      errors.push(`Node "${node.id}" has invalid type: "${node.type}"`)
    }

    if (node.type === 'start') {
      startCount++
    }
  }

  // Must have exactly 1 start node
  if (startCount === 0) {
    errors.push('Workflow must have exactly 1 start node')
  } else if (startCount > 1) {
    errors.push(`Workflow must have exactly 1 start node, found ${startCount}`)
  }

  // Must have at least 1 end node
  const endCount = nodes.filter(n => n.type === 'end').length
  if (endCount === 0) {
    errors.push('Workflow must have at least 1 end node')
  }

  // Validate each edge
  for (const edge of edges) {
    if (!edge.id || typeof edge.id !== 'string') {
      errors.push('Each edge must have a string "id"')
      continue
    }

    if (!edge.source || !nodeIds.has(edge.source)) {
      errors.push(`Edge "${edge.id}" references non-existent source node: "${edge.source}"`)
    }
    if (!edge.target || !nodeIds.has(edge.target)) {
      errors.push(`Edge "${edge.id}" references non-existent target node: "${edge.target}"`)
    }

    // No self-loops
    if (edge.source && edge.source === edge.target) {
      errors.push(`Edge "${edge.id}" is a self-loop on node "${edge.source}"`)
    }
  }

  // Cycle detection (Kahn's algorithm)
  if (errors.length === 0) {
    const cycleError = detectCycles(nodes, edges)
    if (cycleError) {
      errors.push(cycleError)
    }
  }

  return { valid: errors.length === 0, errors }
}

// ---- Cycle Detection (Kahn's Algorithm) ----

function detectCycles(nodes: ValidationNode[], edges: ValidationEdge[]): string | null {
  const inDegree = new Map<string, number>()
  for (const node of nodes) {
    inDegree.set(node.id, 0)
  }
  for (const edge of edges) {
    inDegree.set(edge.target, (inDegree.get(edge.target) ?? 0) + 1)
  }

  const queue: string[] = []
  for (const [nodeId, deg] of inDegree) {
    if (deg === 0) queue.push(nodeId)
  }

  let processed = 0
  while (queue.length > 0) {
    const nodeId = queue.shift()!
    processed++

    for (const edge of edges) {
      if (edge.source !== nodeId) continue
      const newDeg = (inDegree.get(edge.target) ?? 1) - 1
      inDegree.set(edge.target, newDeg)
      if (newDeg === 0) {
        queue.push(edge.target)
      }
    }
  }

  if (processed < nodes.length) {
    return `Workflow contains a cycle (${nodes.length - processed} nodes involved)`
  }

  return null
}
