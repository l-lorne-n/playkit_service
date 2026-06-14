"use client"

import { memo } from "react"
import { Handle, Position, type NodeProps } from "@xyflow/react"
import { useTranslations } from "next-intl"
import { NODE_DEFINITIONS } from "@/lib/microbackend/plugins/registry"
import type { NodeType } from "@/lib/microbackend/types"
import { cn } from "@/lib/utils"

interface WorkflowNodeData {
  label: string
  config: Record<string, unknown>
  [key: string]: unknown
}

function WorkflowNodeComponent({ data, type, selected }: NodeProps & { type: string }) {
  const t = useTranslations("dashboard.workflow.node")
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
      {/* Input handle — left side (not for start node) */}
      {nodeType !== 'start' && (
        <Handle type="target" position={Position.Left} className="!w-3 !h-3 !bg-muted-foreground !border-2 !border-background" />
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

      {/* Output handle — right side */}
      {nodeType !== 'end' && !isCondition && (
        <Handle type="source" position={Position.Right} className="!w-3 !h-3 !bg-muted-foreground !border-2 !border-background" />
      )}

      {/* Condition node: True (top-right) / False (bottom-right) handles */}
      {isCondition && (
        <>
          <Handle
            type="source"
            position={Position.Right}
            id="true"
            className="!w-3 !h-3 !bg-green-500 !border-2 !border-background"
            style={{ top: '30%' }}
          />
          <Handle
            type="source"
            position={Position.Right}
            id="false"
            className="!w-3 !h-3 !bg-red-500 !border-2 !border-background"
            style={{ top: '70%' }}
          />
          {/* Labels beside handles */}
          <div className="absolute right-[-30px] top-[30%] -translate-y-1/2 text-[9px] text-green-500 font-medium">{t("conditionTrueLabel")}</div>
          <div className="absolute right-[-30px] top-[70%] -translate-y-1/2 text-[9px] text-red-500 font-medium">{t("conditionFalseLabel")}</div>
        </>
      )}
    </div>
  )
}

export const WorkflowNode = memo(WorkflowNodeComponent)
