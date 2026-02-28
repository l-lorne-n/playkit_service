// Microbackend types - shared between editor and runtime
// This is a subset of the full types.ts from apps/microbackend,
// containing only the types needed by the dashboard UI components.

export type VarType = 'text' | 'number' | 'bool' | 'file' | 'json' | 'audio'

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

export interface OutputVar {
  variable: string
  type: VarType
  description: string
}

export interface InputField {
  variable: string
  label?: string
  type: VarType
  required: boolean
  maxLength?: number
  default?: unknown
}

export type ValueSelector = string[]
