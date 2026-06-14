"use client"

import { useTranslations } from "next-intl"
import { NODE_CATEGORIES, NODE_DEFINITIONS } from "@/lib/microbackend/plugins/registry"
import type { NodeType } from "@/lib/microbackend/types"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Button } from "@/components/ui/button"

interface NodeToolbarProps {
  onAddNode: (type: NodeType) => void
}

export function NodeToolbar({ onAddNode }: NodeToolbarProps) {
  const t = useTranslations("dashboard.workflow.toolbar")
  return (
    <div className="w-48 border-r bg-card">
      <div className="p-3 border-b">
        <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">{t("nodes")}</span>
      </div>
      <ScrollArea className="h-[calc(100%-40px)]">
        <div className="p-2 space-y-4">
          {NODE_CATEGORIES.map(cat => (
            <div key={cat.key}>
              <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider px-1">
                {cat.label}
              </span>
              <div className="mt-1 space-y-0.5">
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
                      onClick={() => onAddNode(type as NodeType)}
                    >
                      <div
                        className="w-4 h-4 rounded flex items-center justify-center mr-2 shrink-0"
                        style={{ backgroundColor: `${def.color}20`, color: def.color }}
                      >
                        <Icon className="w-2.5 h-2.5" />
                      </div>
                      {def.label}
                    </Button>
                  )
                })}
              </div>
            </div>
          ))}
        </div>
      </ScrollArea>
    </div>
  )
}
