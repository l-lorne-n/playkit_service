import type { LucideIcon } from "lucide-react"
import {
  Play,
  Search,
  PenTool,
  Upload,
  Download,
  MessageSquare,
  Image,
  Box,
  Mic,
  DollarSign,
  GitBranch,
  Shuffle,
  Square,
  Globe,
  Dice5,
  Calculator,
  List,
} from "lucide-react"
import type { VarType, NodeType, OutputVar } from "../types"

export interface NodeDefinition {
  type: NodeType
  label: string
  category: 'trigger' | 'logic' | 'data' | 'ai' | 'billing' | 'output'
  icon: LucideIcon
  color: string
  outputs: OutputVar[]
  maxInstances?: number // e.g. start/end = 1
}

export const NODE_DEFINITIONS: Record<NodeType, NodeDefinition> = {
  start: {
    type: 'start',
    label: 'Start',
    category: 'trigger',
    icon: Play,
    color: '#22c55e',
    outputs: [], // Dynamic: based on configured variables
    maxInstances: 1,
  },
  'document-query': {
    type: 'document-query',
    label: 'Document Query',
    category: 'data',
    icon: Search,
    color: '#3b82f6',
    outputs: [
      { variable: 'documents', type: 'json', description: 'List of matching documents' },
      { variable: 'count', type: 'number', description: 'Total count' },
      { variable: 'hasMore', type: 'bool', description: 'Whether more results exist' },
    ],
  },
  'document-write': {
    type: 'document-write',
    label: 'Document Write',
    category: 'data',
    icon: PenTool,
    color: '#3b82f6',
    outputs: [
      { variable: 'id', type: 'text', description: 'Document ID' },
      { variable: 'document', type: 'json', description: 'Written document' },
    ],
  },
  'blob-upload': {
    type: 'blob-upload',
    label: 'Blob Upload',
    category: 'data',
    icon: Upload,
    color: '#8b5cf6',
    outputs: [
      { variable: 'url', type: 'text', description: 'Blob URL' },
      { variable: 'path', type: 'text', description: 'Storage path' },
      { variable: 'size', type: 'number', description: 'File size in bytes' },
      { variable: 'id', type: 'text', description: 'Blob ID' },
    ],
  },
  'blob-read': {
    type: 'blob-read',
    label: 'Blob Read',
    category: 'data',
    icon: Download,
    color: '#8b5cf6',
    outputs: [
      { variable: 'blobs', type: 'json', description: 'List of blobs' },
      { variable: 'url', type: 'text', description: 'Single blob URL' },
      { variable: 'count', type: 'number', description: 'Total count' },
    ],
  },
  'ai-chat': {
    type: 'ai-chat',
    label: 'AI Chat',
    category: 'ai',
    icon: MessageSquare,
    color: '#f59e0b',
    outputs: [
      { variable: 'text', type: 'text', description: 'AI response text' },
      { variable: 'json', type: 'json', description: 'Parsed JSON (if outputFormat=json)' },
      { variable: 'costUsd', type: 'number', description: 'API cost in USD' },
    ],
  },
  'ai-image': {
    type: 'ai-image',
    label: 'AI Image',
    category: 'ai',
    icon: Image,
    color: '#f59e0b',
    outputs: [
      { variable: 'url', type: 'text', description: 'Generated image URL' },
      { variable: 'costUsd', type: 'number', description: 'API cost in USD' },
    ],
  },
  'ai-3d': {
    type: 'ai-3d',
    label: 'AI 3D',
    category: 'ai',
    icon: Box,
    color: '#f59e0b',
    outputs: [
      { variable: 'url', type: 'text', description: 'Generated 3D model URL' },
      { variable: 'costUsd', type: 'number', description: 'API cost in USD' },
    ],
  },
  'ai-transcribe': {
    type: 'ai-transcribe',
    label: 'AI Transcribe',
    category: 'ai',
    icon: Mic,
    color: '#f59e0b',
    outputs: [
      { variable: 'text', type: 'text', description: 'Transcribed text' },
      { variable: 'costUsd', type: 'number', description: 'API cost in USD' },
    ],
  },
  billing: {
    type: 'billing',
    label: 'Billing',
    category: 'billing',
    icon: DollarSign,
    color: '#ef4444',
    outputs: [
      { variable: 'charged', type: 'bool', description: 'Whether charge succeeded' },
      { variable: 'amountUsd', type: 'number', description: 'Amount charged' },
      { variable: 'balanceAfter', type: 'number', description: 'Balance after charge' },
      { variable: 'sufficient', type: 'bool', description: 'Whether balance was sufficient' },
    ],
  },
  'http-request': {
    type: 'http-request',
    label: 'HTTP Request',
    category: 'data',
    icon: Globe,
    color: '#3b82f6',
    outputs: [
      { variable: 'statusCode', type: 'number', description: 'HTTP status code' },
      { variable: 'body', type: 'json', description: 'Response body' },
      { variable: 'headers', type: 'json', description: 'Response headers' },
      { variable: 'ok', type: 'bool', description: 'Whether request succeeded (2xx)' },
    ],
  },
  random: {
    type: 'random',
    label: 'Random',
    category: 'logic',
    icon: Dice5,
    color: '#06b6d4',
    outputs: [
      { variable: 'value', type: 'json', description: 'Random value (number, item, or UUID)' },
      { variable: 'items', type: 'json', description: 'Array of picked/shuffled items' },
    ],
  },
  math: {
    type: 'math',
    label: 'Math',
    category: 'logic',
    icon: Calculator,
    color: '#06b6d4',
    outputs: [
      { variable: 'value', type: 'number', description: 'Calculation result' },
    ],
  },
  array: {
    type: 'array',
    label: 'Array',
    category: 'logic',
    icon: List,
    color: '#06b6d4',
    outputs: [
      { variable: 'items', type: 'json', description: 'Result array' },
      { variable: 'value', type: 'json', description: 'Single value result' },
      { variable: 'length', type: 'number', description: 'Result length' },
    ],
  },
  condition: {
    type: 'condition',
    label: 'Condition',
    category: 'logic',
    icon: GitBranch,
    color: '#06b6d4',
    outputs: [], // No data outputs, just True/False handles
  },
  transform: {
    type: 'transform',
    label: 'Transform',
    category: 'logic',
    icon: Shuffle,
    color: '#06b6d4',
    outputs: [], // Dynamic: based on configured outputs
  },
  end: {
    type: 'end',
    label: 'End',
    category: 'output',
    icon: Square,
    color: '#ef4444',
    outputs: [],
  },
}

export const NODE_CATEGORIES = [
  { key: 'data', label: 'Data', types: ['document-query', 'document-write', 'blob-upload', 'blob-read'] },
  { key: 'ai', label: 'AI', types: ['ai-chat', 'ai-image', 'ai-3d', 'ai-transcribe'] },
  { key: 'billing', label: 'Billing', types: ['billing'] },
  { key: 'logic', label: 'Logic', types: ['condition', 'transform', 'random', 'math', 'array'] },
  { key: 'output', label: 'Output', types: ['end'] },
] as const
