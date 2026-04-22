"use client"

import { BaseEdge, EdgeLabelRenderer, getBezierPath, type EdgeProps } from "@xyflow/react"
import { Plus } from "lucide-react"
import { useState, useCallback } from "react"
import { useTranslations } from "next-intl"
import { NODE_CATEGORIES, NODE_DEFINITIONS } from "@/lib/microbackend/plugins/registry"
import type { NodeType } from "@/lib/microbackend/types"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Button } from "@/components/ui/button"
import { ScrollArea } from "@/components/ui/scroll-area"

interface AnimatedEdgeData {
  onInsertNode?: (nodeType: NodeType, sourceId: string, targetId: string) => void
  [key: string]: unknown
}

export function AnimatedEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  style = {},
  selected,
  source,
  target,
  data,
}: EdgeProps) {
  const t = useTranslations("dashboard.workflowEditor")

  const [edgePath, labelX, labelY] = getBezierPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
  })

  const [hovering, setHovering] = useState(false)
  const [pickerOpen, setPickerOpen] = useState(false)
  const edgeData = data as AnimatedEdgeData | undefined

  const handleInsert = useCallback((type: NodeType) => {
    edgeData?.onInsertNode?.(type, source, target)
    setPickerOpen(false)
  }, [edgeData, source, target])

  return (
    <>
      <BaseEdge
        path={edgePath}
        style={{
          stroke: selected ? "hsl(var(--primary))" : "hsl(var(--border))",
          strokeWidth: 2,
          strokeDasharray: "6 3",
          animation: "dashdraw 0.6s linear infinite",
          ...style,
        }}
      />

      <EdgeLabelRenderer>
        <div
          className="nodrag nopan absolute pointer-events-auto"
          style={{
            transform: `translate(-50%, -50%) translate(${labelX}px,${labelY}px)`,
          }}
          onMouseEnter={() => setHovering(true)}
          onMouseLeave={() => !pickerOpen && setHovering(false)}
        >
          {(hovering || pickerOpen) && (
            <Popover open={pickerOpen} onOpenChange={setPickerOpen}>
              <PopoverTrigger asChild>
                <button
                  className="flex items-center justify-center w-5 h-5 rounded-full bg-background border border-border shadow-sm hover:bg-accent hover:border-primary transition-all"
                  title={t('insertNode')}
                >
                  <Plus className="w-3 h-3" />
                </button>
              </PopoverTrigger>
              <PopoverContent className="w-48 p-1" align="center">
                <ScrollArea className="max-h-[200px]">
                  {NODE_CATEGORIES.map(cat => (
                    <div key={cat.key}>
                      <div className="text-[10px] font-semibold text-muted-foreground uppercase px-2 py-1">
                        {cat.label}
                      </div>
                      {cat.types.map(type => {
                        const def = NODE_DEFINITIONS[type as NodeType]
                        if (!def) return null
                        const Icon = def.icon
                        return (
                          <Button
                            key={type}
                            variant="ghost"
                            size="sm"
                            className="w-full justify-start h-7 text-xs"
                            onClick={() => handleInsert(type as NodeType)}
                          >
                            <div
                              className="w-4 h-4 rounded flex items-center justify-center mr-2"
                              style={{ backgroundColor: `${def.color}20`, color: def.color }}
                            >
                              <Icon className="w-2.5 h-2.5" />
                            </div>
                            {def.label}
                          </Button>
                        )
                      })}
                    </div>
                  ))}
                </ScrollArea>
              </PopoverContent>
            </Popover>
          )}
        </div>
      </EdgeLabelRenderer>
    </>
  )
}
