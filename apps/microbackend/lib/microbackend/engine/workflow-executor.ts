import type {
  WorkflowDefinition,
  WorkflowNode,
  WorkflowEdge,
  VariablePool,
  ExecutionContext,
  ExecutionResult,
} from "../types"
import { resolveConfigValue, resolveTemplate } from "./variable-resolver"
import { executeDocumentQuery, executeDocumentWrite } from "../steps/document-step"
import { executeBlobUpload, executeBlobRead } from "../steps/blob-step"
import { executeAiChat, executeAiImage, executeAi3d, executeAiTranscribe } from "../steps/ai-step"
import { executeBilling } from "../steps/billing-step"
import * as Sentry from "@sentry/nextjs"

/**
 * Executes a workflow definition against an initialized variable pool.
 * Uses a JSON interpreter approach — no code generation.
 */
export async function executeWorkflow(
  definition: WorkflowDefinition,
  ctx: ExecutionContext
): Promise<ExecutionResult> {
  const startTime = Date.now()
  let stepsExecuted = 0

  try {
    const { nodes, edges } = definition
    const nodeMap = new Map(nodes.map(n => [n.id, n]))
    const edgesBySource = buildEdgeMap(edges, 'source')
    const edgesByTarget = buildEdgeMap(edges, 'target')

    // Find the start node
    const startNode = nodes.find(n => n.type === 'start')
    if (!startNode) {
      return { success: false, error: 'No start node found', stepsExecuted: 0, durationMs: 0 }
    }

    // Build in-degree map for Kahn's algorithm (parallel-aware topological execution)
    const inDegree = new Map<string, number>()
    for (const node of nodes) {
      inDegree.set(node.id, 0)
    }
    for (const edge of edges) {
      inDegree.set(edge.target, (inDegree.get(edge.target) ?? 0) + 1)
    }

    // Execute in waves: each wave contains nodes whose dependencies are all resolved
    const executed = new Set<string>()
    // Start node is already in the pool
    executed.add(startNode.id)

    // Decrement in-degree for start node's successors
    const readyQueue: string[] = []
    for (const edge of edgesBySource.get(startNode.id) ?? []) {
      const newDeg = (inDegree.get(edge.target) ?? 1) - 1
      inDegree.set(edge.target, newDeg)
      if (newDeg === 0 && !executed.has(edge.target)) {
        readyQueue.push(edge.target)
      }
    }

    while (readyQueue.length > 0) {
      // Partition ready nodes into parallel batch
      const batch = readyQueue.splice(0)

      // Separate end nodes (process after non-end nodes)
      const endNodes: string[] = []
      const actionNodes: string[] = []

      for (const nodeId of batch) {
        const node = nodeMap.get(nodeId)
        if (!node) continue
        if (node.type === 'end') {
          endNodes.push(nodeId)
        } else {
          actionNodes.push(nodeId)
        }
      }

      // Execute action nodes in parallel
      if (actionNodes.length > 0) {
        const tasks = actionNodes.map(async (nodeId) => {
          const node = nodeMap.get(nodeId)!

          // Check if this node is reachable (not on a dead branch)
          if (!isNodeReachable(nodeId, edgesByTarget, nodeMap, ctx.pool)) {
            return { nodeId, skipped: true }
          }

          // Handle condition node branching
          if (node.type === 'condition') {
            const taken = evaluateCondition(node, ctx.pool)
            ctx.pool[node.id] = { _branch: taken ? 'true' : 'false' }
            return { nodeId, skipped: false }
          }

          // Execute action node
          const result = await executeNode(node, ctx)
          ctx.pool[node.id] = result
          return { nodeId, skipped: false }
        })

        const results = await Promise.all(tasks)
        for (const r of results) {
          if (!r.skipped) stepsExecuted++
          executed.add(r.nodeId)

          // Enqueue successors whose dependencies are now met
          for (const edge of edgesBySource.get(r.nodeId) ?? []) {
            if (executed.has(edge.target)) continue
            const newDeg = (inDegree.get(edge.target) ?? 1) - 1
            inDegree.set(edge.target, newDeg)
            if (newDeg === 0) {
              readyQueue.push(edge.target)
            }
          }
        }
      }

      // Process end nodes (return from the first reachable one)
      for (const nodeId of endNodes) {
        const node = nodeMap.get(nodeId)!
        if (!isNodeReachable(nodeId, edgesByTarget, nodeMap, ctx.pool)) {
          executed.add(nodeId)
          continue
        }
        const outputData = resolveEndNodeOutputs(node, ctx.pool)
        const statusCode = (node.data.config.statusCode as number) ?? 200
        return {
          success: true,
          data: outputData,
          statusCode,
          stepsExecuted,
          durationMs: Date.now() - startTime,
        }
      }
    }

    // If no end node was reached, return the pool of the last executed node
    return {
      success: true,
      data: {},
      stepsExecuted,
      durationMs: Date.now() - startTime,
    }
  } catch (error) {
    Sentry.captureException(error)
    return {
      success: false,
      error: error instanceof Error ? error.message : String(error),
      stepsExecuted,
      durationMs: Date.now() - startTime,
    }
  }
}

// ============================================================
// Node execution dispatcher
// ============================================================

async function executeNode(
  node: WorkflowNode,
  ctx: ExecutionContext
): Promise<Record<string, unknown>> {
  const { pool } = ctx
  const config = node.data.config

  const resolve = (key: string) => resolveConfigValue(pool, config[key])
  const resolveStr = (key: string) => {
    const val = resolve(key)
    return val !== undefined && val !== null ? String(val) : undefined
  }

  switch (node.type) {
    case 'document-query':
      return executeDocumentQuery(ctx.gameId, {
        collection: String(resolve('collection') ?? ''),
        userId: resolveStr('userId'),
        filter: resolve('filter') as Record<string, unknown> | undefined,
        mode: (config.mode as 'query' | 'count_only') ?? 'query',
        limit: resolve('limit') as number | undefined,
        offset: resolve('offset') as number | undefined,
        sortBy: config.sortBy as 'newest' | 'oldest' | 'last_updated' | undefined,
      })

    case 'document-write':
      return executeDocumentWrite(ctx.gameId, {
        operation: config.operation as 'insert' | 'update' | 'upsert' | 'delete',
        collection: String(resolve('collection') ?? ''),
        docId: resolveStr('docId'),
        docKey: resolveStr('docKey'),
        userId: resolveStr('userId'),
        data: resolve('data'),
      })

    case 'blob-upload': {
      const file = resolve('file')
      const pathTemplate = config.pathTemplate as string | undefined
      const pathName = pathTemplate
        ? String(resolveTemplate(pool, pathTemplate))
        : `uploads/${Date.now()}`

      return executeBlobUpload(ctx.gameId, {
        file: file as Buffer | ArrayBuffer | Blob,
        pathName,
        contentType: resolveStr('contentType'),
        userId: resolveStr('userId'),
        maxSizeBytes: config.maxSizeBytes as number | undefined,
      })
    }

    case 'blob-read':
      return executeBlobRead(ctx.gameId, {
        mode: (config.mode as 'list' | 'get') ?? 'list',
        prefix: resolveStr('prefix'),
        blobId: resolveStr('blobId'),
        userId: resolveStr('userId'),
        limit: resolve('limit') as number | undefined,
      })

    case 'ai-chat':
      return executeAiChat({
        model: String(config.model ?? ''),
        systemPrompt: config.systemPrompt
          ? String(resolveTemplate(pool, config.systemPrompt as string))
          : undefined,
        userMessage: String(resolveTemplate(pool, (config.userMessage as string) ?? '')),
        temperature: config.temperature as number | undefined,
        maxTokens: config.maxTokens as number | undefined,
        outputFormat: config.outputFormat as 'text' | 'json' | undefined,
      })

    case 'ai-image':
      return executeAiImage({
        model: String(config.model ?? ''),
        prompt: String(resolveTemplate(pool, (config.prompt as string) ?? '')),
        size: config.size as string | undefined,
      })

    case 'ai-3d':
      return executeAi3d({
        model: String(config.model ?? ''),
        prompt: String(resolveTemplate(pool, (config.prompt as string) ?? '')),
      })

    case 'ai-transcribe':
      return executeAiTranscribe({
        model: String(config.model ?? ''),
        audio: resolve('audio') as Buffer | ArrayBuffer | Blob,
        language: resolveStr('language'),
      })

    case 'billing': {
      const sys = ctx.pool['start']?.sys as Record<string, unknown> | undefined
      const callerUserId = sys?.userId as string | undefined
      const tokenType = sys?.tokenType as string | undefined
      // Auto-determine target: player token → charge player, developer token → charge developer
      const target = tokenType === 'developer' ? 'developer' : 'player'
      return executeBilling(ctx.ownerId, {
        action: (config.action as 'charge' | 'check_balance') ?? 'charge',
        target,
        amountUsd: Number(resolve('amountUsd') ?? 0),
        description: resolveStr('description'),
        gameId: ctx.gameId,
        callerUserId,
      })
    }

    case 'transform': {
      const outputs = config.outputs as Array<{
        variable: string
        source: unknown
      }> | undefined
      const result: Record<string, unknown> = {}
      if (outputs) {
        for (const output of outputs) {
          result[output.variable] = resolveConfigValue(pool, output.source)
        }
      }
      return result
    }

    default:
      throw new Error(`Unknown node type: ${node.type}`)
  }
}

// ============================================================
// Graph utilities
// ============================================================

function buildEdgeMap(
  edges: WorkflowEdge[],
  key: 'source' | 'target'
): Map<string, WorkflowEdge[]> {
  const map = new Map<string, WorkflowEdge[]>()
  for (const edge of edges) {
    const id = edge[key]
    if (!map.has(id)) map.set(id, [])
    map.get(id)!.push(edge)
  }
  return map
}


function evaluateCondition(
  node: WorkflowNode,
  pool: VariablePool
): boolean {
  const conditions = node.data.config.conditions as Array<{
    variable: unknown
    operator: string
    value: unknown
    logic?: 'and' | 'or'
  }> | undefined

  if (!conditions || conditions.length === 0) return true

  let result = true

  for (let i = 0; i < conditions.length; i++) {
    const cond = conditions[i]
    const left = resolveConfigValue(pool, cond.variable)
    const right = resolveConfigValue(pool, cond.value)
    const passes = evaluateComparison(left, cond.operator, right)

    if (i === 0) {
      result = passes
    } else if (cond.logic === 'or') {
      result = result || passes
    } else {
      result = result && passes
    }
  }

  return result
}

function evaluateComparison(left: unknown, operator: string, right: unknown): boolean {
  switch (operator) {
    case '==': return left == right
    case '!=': return left != right
    case '>': return Number(left) > Number(right)
    case '<': return Number(left) < Number(right)
    case '>=': return Number(left) >= Number(right)
    case '<=': return Number(left) <= Number(right)
    case 'contains':
      return typeof left === 'string' && typeof right === 'string' && left.includes(right)
    case 'not_contains':
      return typeof left === 'string' && typeof right === 'string' && !left.includes(right)
    case 'is_empty':
      return left === null || left === undefined || left === '' ||
        (Array.isArray(left) && left.length === 0)
    case 'is_not_empty':
      return left !== null && left !== undefined && left !== '' &&
        !(Array.isArray(left) && left.length === 0)
    default:
      return false
  }
}

function isNodeReachable(
  nodeId: string,
  edgesByTarget: Map<string, WorkflowEdge[]>,
  nodeMap: Map<string, WorkflowNode>,
  pool: VariablePool
): boolean {
  const incomingEdges = edgesByTarget.get(nodeId) ?? []

  for (const edge of incomingEdges) {
    const sourceNode = nodeMap.get(edge.source)
    if (!sourceNode) continue

    // If the source is a condition node, check if this branch was taken
    if (sourceNode.type === 'condition') {
      const branchResult = pool[sourceNode.id]?._branch as string | undefined
      if (branchResult && edge.sourceHandle && branchResult !== edge.sourceHandle) {
        return false // This branch was not taken
      }
    }
  }

  return true
}

function resolveEndNodeOutputs(
  node: WorkflowNode,
  pool: VariablePool
): Record<string, unknown> {
  const outputs = node.data.config.outputs as Array<{
    variable: string
    source: unknown
  }> | undefined

  if (!outputs) return {}

  const result: Record<string, unknown> = {}
  for (const output of outputs) {
    result[output.variable] = resolveConfigValue(pool, output.source)
  }
  return result
}
