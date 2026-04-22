"use client"

import { useMemo, useState, useCallback } from "react"
import { useTranslations } from "next-intl"
import { useAtomValue } from "jotai"
import { nodesAtom, edgesAtom } from "@/lib/microbackend/editor/atoms"
import { NODE_DEFINITIONS } from "@/lib/microbackend/plugins/registry"
import type { NodeType, OutputVar, InputField, VarType, ValueSelector } from "@/lib/microbackend/types"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { ScrollArea } from "@/components/ui/scroll-area"
import { cn } from "@/lib/utils"
import { ChevronDown, Search, X } from "lucide-react"

// ============================================================
// Available variable for selection
// ============================================================

interface AvailableVariable {
  nodeId: string
  nodeLabel: string
  nodeType: NodeType
  nodeColor: string
  variable: string
  type: VarType
  description: string
  /** Full selector path */
  selector: ValueSelector
  /** Display string: "nodeLabel.variable" */
  display: string
}

// ============================================================
// Get upstream nodes of the current node (by topological order)
// ============================================================

function getUpstreamNodeIds(currentNodeId: string, nodes: any[], edges: any[]): Set<string> {
  const upstream = new Set<string>()
  // Build reverse adjacency list: target → sources
  const incomingMap = new Map<string, string[]>()
  for (const edge of edges) {
    if (!incomingMap.has(edge.target)) incomingMap.set(edge.target, [])
    incomingMap.get(edge.target)!.push(edge.source)
  }

  // BFS backwards from current node
  const queue = [currentNodeId]
  while (queue.length > 0) {
    const nodeId = queue.shift()!
    const sources = incomingMap.get(nodeId) ?? []
    for (const src of sources) {
      if (!upstream.has(src)) {
        upstream.add(src)
        queue.push(src)
      }
    }
  }

  return upstream
}

// ============================================================
// Build the list of available variables from upstream nodes
// ============================================================

function getAvailableVariables(
  currentNodeId: string,
  nodes: any[],
  edges: any[],
  filterType?: VarType
): AvailableVariable[] {
  const upstreamIds = getUpstreamNodeIds(currentNodeId, nodes, edges)
  const variables: AvailableVariable[] = []

  for (const node of nodes) {
    if (!upstreamIds.has(node.id)) continue

    const nodeType = node.type as NodeType
    const def = NODE_DEFINITIONS[nodeType]
    if (!def) continue

    const nodeLabel = (node.data?.label as string) || def.label
    const nodeColor = def.color

    // Start node: dynamic outputs based on configured variables + sys.*
    if (nodeType === 'start') {
      const inputVars = (node.data?.config?.variables as InputField[]) ?? []
      for (const v of inputVars) {
        variables.push({
          nodeId: node.id,
          nodeLabel,
          nodeType,
          nodeColor,
          variable: v.variable,
          type: v.type,
          description: v.label || v.variable,
          selector: [node.id, v.variable],
          display: `${nodeLabel}.${v.variable}`,
        })
      }
      // System variables
      const sysVars: Array<{ variable: string; type: VarType; description: string }> = [
        { variable: 'sys.userId', type: 'text', description: 'Caller user ID' },
        { variable: 'sys.gameId', type: 'text', description: 'Game ID' },
        { variable: 'sys.timestamp', type: 'number', description: 'Request timestamp' },
        { variable: 'sys.tokenType', type: 'text', description: 'Token type (player/developer)' },
      ]
      for (const sv of sysVars) {
        variables.push({
          nodeId: node.id,
          nodeLabel,
          nodeType,
          nodeColor,
          variable: sv.variable,
          type: sv.type,
          description: sv.description,
          selector: [node.id, 'sys', sv.variable.split('.')[1]],
          display: `${nodeLabel}.${sv.variable}`,
        })
      }
      continue
    }

    // Transform node: dynamic outputs
    if (nodeType === 'transform') {
      const outputs = (node.data?.config?.outputs as Array<{ variable: string; type?: VarType }>) ?? []
      for (const o of outputs) {
        variables.push({
          nodeId: node.id,
          nodeLabel,
          nodeType,
          nodeColor,
          variable: o.variable,
          type: o.type ?? 'text',
          description: `Transform output`,
          selector: [node.id, o.variable],
          display: `${nodeLabel}.${o.variable}`,
        })
      }
      continue
    }

    // Static outputs from registry
    for (const output of def.outputs) {
      variables.push({
        nodeId: node.id,
        nodeLabel,
        nodeType,
        nodeColor,
        variable: output.variable,
        type: output.type,
        description: output.description,
        selector: [node.id, output.variable],
        display: `${nodeLabel}.${output.variable}`,
      })
    }
  }

  // Filter by type if specified
  if (filterType) {
    return variables.filter(v => v.type === filterType)
  }

  return variables
}

// ============================================================
// Type color mapping
// ============================================================

const TYPE_COLORS: Record<VarType, string> = {
  text: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400',
  number: 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400',
  bool: 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400',
  file: 'bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-400',
  json: 'bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400',
  audio: 'bg-pink-100 text-pink-700 dark:bg-pink-900/30 dark:text-pink-400',
}

// ============================================================
// VariableSelector component
// ============================================================

export interface VariableSelectorProps {
  /** Currently selected value — ValueSelector tuple, literal string, or null */
  value: ValueSelector | string | null
  /** Callback when a variable is selected or literal typed */
  onChange: (selector: ValueSelector | string | null) => void
  /** Current node ID (to determine upstream) */
  currentNodeId: string
  /** Optional filter: only show variables of this type */
  filterType?: VarType
  /** Placeholder text */
  placeholder?: string
  /** className for root element */
  className?: string
  /** Allow typing a literal value (default: false) */
  allowLiteral?: boolean
  /** Placeholder for the literal input */
  literalPlaceholder?: string
}

export function VariableSelector({
  value,
  onChange,
  currentNodeId,
  filterType,
  placeholder = "Select variable...",
  className,
  allowLiteral = false,
  literalPlaceholder = "Type a value...",
}: VariableSelectorProps) {
  const t = useTranslations("dashboard.workflowEditor")
  const nodes = useAtomValue(nodesAtom)
  const edges = useAtomValue(edgesAtom)
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState('')

  const isLiteral = typeof value === 'string'
  const isSelector = Array.isArray(value)

  const available = useMemo(
    () => getAvailableVariables(currentNodeId, nodes, edges, filterType),
    [currentNodeId, nodes, edges, filterType]
  )

  const filtered = useMemo(() => {
    if (!search) return available
    const lower = search.toLowerCase()
    return available.filter(v =>
      v.display.toLowerCase().includes(lower) ||
      v.description.toLowerCase().includes(lower)
    )
  }, [available, search])

  // Group by node
  const grouped = useMemo(() => {
    const map = new Map<string, AvailableVariable[]>()
    for (const v of filtered) {
      if (!map.has(v.nodeId)) map.set(v.nodeId, [])
      map.get(v.nodeId)!.push(v)
    }
    return map
  }, [filtered])

  // Find current selection display
  const selectedDisplay = useMemo(() => {
    if (!isSelector) return null
    return available.find(v =>
      v.selector.length === (value as ValueSelector).length &&
      v.selector.every((s, i) => s === (value as ValueSelector)[i])
    )
  }, [value, isSelector, available])

  const handleSelect = useCallback((v: AvailableVariable) => {
    onChange(v.selector)
    setOpen(false)
    setSearch('')
  }, [onChange])

  const handleClear = useCallback((e: React.MouseEvent) => {
    e.stopPropagation()
    onChange(null)
  }, [onChange])

  // Literal mode: render a text input with a toggle to switch to variable selector
  if (allowLiteral && (isLiteral || !value)) {
    return (
      <div className={cn("flex gap-1", className)}>
        <Input
          value={isLiteral ? (value as string) : ''}
          onChange={(e) => onChange(e.target.value || null)}
          placeholder={literalPlaceholder}
          className="h-8 text-sm flex-1"
        />
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger asChild>
            <button
              type="button"
              title={t('selectFromVariable')}
              className="flex items-center justify-center h-8 w-8 shrink-0 rounded-md border border-input bg-background hover:bg-accent transition-colors"
            >
              <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
            </button>
          </PopoverTrigger>
          <PopoverContent className="w-72 p-0" align="end">
            <VariableList
              search={search}
              onSearchChange={setSearch}
              grouped={grouped}
              available={available}
              value={null}
              onSelect={handleSelect}
            />
          </PopoverContent>
        </Popover>
      </div>
    )
  }

  // Variable selector mode (with optional switch back to literal)
  return (
    <div className={cn("flex gap-1", allowLiteral ? "" : "", className)}>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button
            type="button"
            className={cn(
              "flex h-8 w-full items-center justify-between rounded-md border border-input bg-background px-2 text-xs",
              "hover:bg-accent hover:text-accent-foreground transition-colors",
              "focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring",
            )}
          >
            {selectedDisplay ? (
              <div className="flex items-center gap-1.5 min-w-0">
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: selectedDisplay.nodeColor }}
                />
                <span className="truncate font-mono">{selectedDisplay.display}</span>
                <Badge variant="outline" className={cn("text-[9px] px-1 py-0 shrink-0", TYPE_COLORS[selectedDisplay.type])}>
                  {selectedDisplay.type}
                </Badge>
              </div>
            ) : (
              <span className="text-muted-foreground">{placeholder}</span>
            )}
            <div className="flex items-center gap-1 shrink-0 ml-1">
              {value && (
                <X className="h-3 w-3 text-muted-foreground hover:text-foreground" onClick={handleClear} />
              )}
              <ChevronDown className="h-3 w-3 text-muted-foreground" />
            </div>
          </button>
        </PopoverTrigger>
        <PopoverContent className="w-72 p-0" align="start">
          <VariableList
            search={search}
            onSearchChange={setSearch}
            grouped={grouped}
            available={available}
            value={isSelector ? (value as ValueSelector) : null}
            onSelect={handleSelect}
            allowLiteral={allowLiteral}
            onSwitchToLiteral={() => { onChange(''); setOpen(false) }}
          />
        </PopoverContent>
      </Popover>
    </div>
  )
}

/** Shared variable list dropdown content */
function VariableList({
  search,
  onSearchChange,
  grouped,
  available,
  value,
  onSelect,
  allowLiteral,
  onSwitchToLiteral,
}: {
  search: string
  onSearchChange: (s: string) => void
  grouped: Map<string, AvailableVariable[]>
  available: AvailableVariable[]
  value: ValueSelector | null
  onSelect: (v: AvailableVariable) => void
  allowLiteral?: boolean
  onSwitchToLiteral?: () => void
}) {
  const t = useTranslations("dashboard.workflowEditor")
  return (
    <>
      {/* Search */}
      <div className="flex items-center border-b px-2">
        <Search className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
        <Input
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder={t('searchVariables')}
          className="h-8 border-0 focus-visible:ring-0 text-xs"
        />
      </div>

      <ScrollArea className="max-h-[280px]">
        {allowLiteral && onSwitchToLiteral && (
          <button
            type="button"
            className="w-full flex items-center gap-2 px-3 py-1.5 text-xs text-left hover:bg-accent transition-colors border-b"
            onClick={onSwitchToLiteral}
          >
            <span className="text-muted-foreground">{t('typeValueInstead')}</span>
          </button>
        )}
        {grouped.size === 0 ? (
          <div className="p-3 text-center text-xs text-muted-foreground">
            {available.length === 0
              ? t('noUpstreamVariables')
              : t('noMatchingVariables')}
          </div>
        ) : (
          <div className="p-1">
            {Array.from(grouped.entries()).map(([nodeId, vars]) => {
              const first = vars[0]
              return (
                <div key={nodeId} className="mb-1">
                  {/* Node group header */}
                  <div className="flex items-center gap-1.5 px-2 py-1">
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: first.nodeColor }}
                    />
                    <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">
                      {first.nodeLabel}
                    </span>
                  </div>

                  {/* Variables */}
                  {vars.map(v => {
                    const isSelected = value &&
                      v.selector.length === value.length &&
                      v.selector.every((s, i) => s === value[i])
                    return (
                      <button
                        key={`${v.nodeId}.${v.variable}`}
                        type="button"
                        className={cn(
                          "w-full flex items-center gap-2 px-2 py-1 rounded-sm text-xs text-left",
                          "hover:bg-accent transition-colors",
                          isSelected && "bg-accent"
                        )}
                        onClick={() => onSelect(v)}
                      >
                        <Badge
                          variant="outline"
                          className={cn("text-[9px] px-1 py-0 shrink-0 font-normal", TYPE_COLORS[v.type])}
                        >
                          {v.type}
                        </Badge>
                        <span className="font-mono font-medium truncate">{v.variable}</span>
                        <span className="text-muted-foreground truncate ml-auto text-[10px]">{v.description}</span>
                      </button>
                    )
                  })}
                </div>
              )
            })}
          </div>
        )}
      </ScrollArea>
    </>
  )
}

// ============================================================
// Utility: get available variables as a flat list (used by TemplateTextEditor)
// ============================================================

export { getAvailableVariables, type AvailableVariable, TYPE_COLORS }
