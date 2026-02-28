// ============================================================
// Core Microbackend Type Definitions
// ============================================================

/** Variable types — 6 basic types */
export type VarType = 'text' | 'number' | 'bool' | 'file' | 'json' | 'audio'

/** Structured variable selector: [nodeId, ...fieldPath] */
export type ValueSelector = [string, ...string[]]

/** Node output variable declaration */
export interface OutputVar {
  variable: string
  type: VarType
  description: string
}

/** Input field definition for Start node */
export interface InputField {
  variable: string
  label: string
  type: VarType
  required: boolean
  maxLength?: number
  default?: unknown
  hint?: string
}

/** Variable pool: nodeId → { variableName → value } */
export type VariablePool = Record<string, Record<string, unknown>>

/** System variables injected by the platform */
export interface SystemVariables {
  userId: string
  gameId: string
  timestamp: number
  tokenType: string
}

// ============================================================
// Workflow Definition (stored in workflow_definitions.definition_json)
// ============================================================

export type NodeType =
  | 'start'
  | 'document-query'
  | 'document-write'
  | 'blob-upload'
  | 'blob-read'
  | 'ai-chat'
  | 'ai-image'
  | 'ai-3d'
  | 'ai-transcribe'
  | 'billing'
  | 'http-request'
  | 'random'
  | 'math'
  | 'array'
  | 'condition'
  | 'transform'
  | 'end'

export interface WorkflowNode {
  id: string
  type: NodeType
  data: {
    label: string
    config: Record<string, unknown>
  }
  position: { x: number; y: number }
}

export interface WorkflowEdge {
  id: string
  source: string
  target: string
  sourceHandle?: string // 'true' | 'false' for condition nodes
}

export interface WorkflowDefinition {
  nodes: WorkflowNode[]
  edges: WorkflowEdge[]
}

// ============================================================
// Execution Context
// ============================================================

export interface StepTrace {
  nodeId: string
  nodeType: NodeType
  durationMs: number
  input: Record<string, unknown>
  output: Record<string, unknown>
  error?: string
}

export interface ExecutionContext {
  gameId: string
  ownerId: string
  workflowId: string
  executionId: string
  pool: VariablePool
  /** Maximum execution duration in ms (default: 30000) */
  maxDurationMs?: number
  /** Maximum accumulated AI/billing cost in USD (default: 1.00) */
  maxCostUsd?: number
  /** Running total of costs incurred by AI and billing nodes */
  accumulatedCostUsd?: number
  /** When present, per-node traces are collected (test mode only) */
  trace?: StepTrace[]
}

export interface ExecutionResult {
  success: boolean
  data?: Record<string, unknown>
  error?: string
  statusCode?: number
  stepsExecuted: number
  durationMs: number
}
