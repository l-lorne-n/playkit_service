"use client"

import { memo } from "react"
import { Handle, Position, type NodeProps } from "@xyflow/react"
import { NODE_DEFINITIONS } from "@/lib/microbackend/plugins/registry"
import type { NodeType } from "@/lib/microbackend/types"
import { cn } from "@/lib/utils"

interface WorkflowNodeData {
  label: string
  config: Record<string, unknown>
  [key: string]: unknown
}

function WorkflowNodeComponent({ data, type, selected }: NodeProps & { type: string }) {
  const nodeType = type as NodeType
  const def = NODE_DEFINITIONS[nodeType]
  if (!def) return null

  const Icon = def.icon
  const isCondition = nodeType === 'condition'

  return (
    <div
      className={cn(
        "rounded-lg border-2 bg-card px-3 py-2 shadow-sm min-w-[160px] transition-colors",
        selected ? "border-primary ring-2 ring-primary/20" : "border-border"
      )}
    >
      {/* Input handle (not for start node) */}
      {nodeType !== 'start' && (
        <Handle type="target" position={Position.Top} className="!w-3 !h-3 !bg-muted-foreground !border-2 !border-background" />
      )}

      {/* Node header */}
      <div className="flex items-center gap-2">
        <div
          className="flex items-center justify-center w-6 h-6 rounded"
          style={{ backgroundColor: `${def.color}20`, color: def.color }}
        >
          <Icon className="w-3.5 h-3.5" />
        </div>
        <span className="text-sm font-medium truncate">
          {(data as WorkflowNodeData).label || def.label}
        </span>
      </div>

      {/* Output handle(s) */}
      {nodeType !== 'end' && !isCondition && (
        <Handle type="source" position={Position.Bottom} className="!w-3 !h-3 !bg-muted-foreground !border-2 !border-background" />
      )}

      {/* Condition node: True/False handles */}
      {isCondition && (
        <>
          <div className="flex justify-between mt-1 text-[10px] text-muted-foreground px-1">
            <span className="text-green-500">True</span>
            <span className="text-red-500">False</span>
          </div>
          <Handle
            type="source"
            position={Position.Bottom}
            id="true"
            className="!w-3 !h-3 !bg-green-500 !border-2 !border-background"
            style={{ left: '30%' }}
          />
          <Handle
            type="source"
            position={Position.Bottom}
            id="false"
            className="!w-3 !h-3 !bg-red-500 !border-2 !border-background"
            style={{ left: '70%' }}
          />
        </>
      )}
    </div>
  )
}

export const WorkflowNode = memo(WorkflowNodeComponent)
