"use client"

import { useMemo, useState, useRef, useCallback } from "react"
import { useTranslations } from "next-intl"
import { useAtomValue } from "jotai"
import { nodesAtom, edgesAtom } from "@/lib/microbackend/editor/atoms"
import { getAvailableVariables, TYPE_COLORS, type AvailableVariable } from "./variable-selector"
import type { VarType } from "@/lib/microbackend/types"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { ScrollArea } from "@/components/ui/scroll-area"
import { cn } from "@/lib/utils"
import { Variable, Search } from "lucide-react"

// ============================================================
// TemplateTextEditor
//
// A textarea that supports inserting {{#nodeId.field#}} template
// references. Displays a variable insertion button and shows
// a visual preview with colored badges below the textarea.
// ============================================================

interface TemplateTextEditorProps {
  value: string
  onChange: (value: string) => void
  currentNodeId: string
  placeholder?: string
  className?: string
  minHeight?: string
}

export function TemplateTextEditor({
  value,
  onChange,
  currentNodeId,
  placeholder,
  className,
  minHeight = "60px",
}: TemplateTextEditorProps) {
  const t = useTranslations("dashboard.workflowEditor")
  const nodes = useAtomValue(nodesAtom)
  const edges = useAtomValue(edgesAtom)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const [pickerOpen, setPickerOpen] = useState(false)
  const [search, setSearch] = useState('')

  const available = useMemo(
    () => getAvailableVariables(currentNodeId, nodes, edges),
    [currentNodeId, nodes, edges]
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

  const insertVariable = useCallback((v: AvailableVariable) => {
    const templateStr = `{{#${v.nodeId}.${v.variable}#}}`
    const textarea = textareaRef.current
    if (textarea) {
      const start = textarea.selectionStart
      const end = textarea.selectionEnd
      const before = value.slice(0, start)
      const after = value.slice(end)
      const newValue = before + templateStr + after
      onChange(newValue)
      // Set cursor position after inserted template
      requestAnimationFrame(() => {
        const newPos = start + templateStr.length
        textarea.setSelectionRange(newPos, newPos)
        textarea.focus()
      })
    } else {
      onChange(value + templateStr)
    }
    setPickerOpen(false)
    setSearch('')
  }, [value, onChange])

  // Parse template string to segments for preview
  const segments = useMemo(() => {
    const parts: Array<{ type: 'text' | 'variable'; content: string; varInfo?: AvailableVariable }> = []
    const regex = /\{\{#([^#]+)#\}\}/g
    let lastIndex = 0
    let match

    while ((match = regex.exec(value)) !== null) {
      if (match.index > lastIndex) {
        parts.push({ type: 'text', content: value.slice(lastIndex, match.index) })
      }
      const path = match[1]
      const varInfo = available.find(v => `${v.nodeId}.${v.variable}` === path)
      parts.push({ type: 'variable', content: path, varInfo: varInfo ?? undefined })
      lastIndex = regex.lastIndex
    }
    if (lastIndex < value.length) {
      parts.push({ type: 'text', content: value.slice(lastIndex) })
    }
    return parts
  }, [value, available])

  const hasTemplates = segments.some(s => s.type === 'variable')

  return (
    <div className={cn("space-y-1.5", className)}>
      {/* Textarea with insert button */}
      <div className="relative">
        <textarea
          ref={textareaRef}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className={cn(
            "flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm",
            "ring-offset-background placeholder:text-muted-foreground",
            "focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring",
            "disabled:cursor-not-allowed disabled:opacity-50",
            "font-mono text-xs pr-8"
          )}
          style={{ minHeight }}
        />

        {/* Insert variable button */}
        <Popover open={pickerOpen} onOpenChange={setPickerOpen}>
          <PopoverTrigger asChild>
            <button
              type="button"
              className={cn(
                "absolute top-1.5 right-1.5 p-1 rounded hover:bg-accent transition-colors",
                "text-muted-foreground hover:text-foreground"
              )}
              title={t('insertVariable')}
            >
              <Variable className="h-3.5 w-3.5" />
            </button>
          </PopoverTrigger>
          <PopoverContent className="w-72 p-0" align="end">
            <div className="flex items-center border-b px-2">
              <Search className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t('searchVariables')}
                className="h-8 border-0 focus-visible:ring-0 text-xs"
                autoFocus
              />
            </div>
            <ScrollArea className="max-h-[240px]">
              {grouped.size === 0 ? (
                <div className="p-3 text-center text-xs text-muted-foreground">
                  {t('noVariables')}
                </div>
              ) : (
                <div className="p-1">
                  {Array.from(grouped.entries()).map(([nodeId, vars]) => {
                    const first = vars[0]
                    return (
                      <div key={nodeId} className="mb-1">
                        <div className="flex items-center gap-1.5 px-2 py-1">
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{ backgroundColor: first.nodeColor }}
                          />
                          <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">
                            {first.nodeLabel}
                          </span>
                        </div>
                        {vars.map(v => (
                          <button
                            key={`${v.nodeId}.${v.variable}`}
                            type="button"
                            className="w-full flex items-center gap-2 px-2 py-1 rounded-sm text-xs text-left hover:bg-accent transition-colors"
                            onClick={() => insertVariable(v)}
                          >
                            <Badge
                              variant="outline"
                              className={cn("text-[9px] px-1 py-0 shrink-0 font-normal", TYPE_COLORS[v.type])}
                            >
                              {v.type}
                            </Badge>
                            <span className="font-mono font-medium truncate">{v.variable}</span>
                          </button>
                        ))}
                      </div>
                    )
                  })}
                </div>
              )}
            </ScrollArea>
          </PopoverContent>
        </Popover>
      </div>

      {/* Visual preview with badges */}
      {hasTemplates && (
        <div className="flex flex-wrap gap-0.5 items-center text-xs px-1">
          {segments.map((seg, i) => {
            if (seg.type === 'text') {
              const trimmed = seg.content.trim()
              if (!trimmed) return null
              return (
                <span key={i} className="text-muted-foreground">
                  {trimmed.length > 20 ? trimmed.slice(0, 20) + '...' : trimmed}
                </span>
              )
            }
            const color = seg.varInfo?.nodeColor ?? '#888'
            const varType = seg.varInfo?.type ?? 'text'
            return (
              <Badge
                key={i}
                variant="outline"
                className={cn(
                  "text-[10px] px-1.5 py-0 font-mono cursor-default",
                  TYPE_COLORS[varType]
                )}
                style={{ borderColor: `${color}40` }}
              >
                {seg.content}
              </Badge>
            )
          })}
        </div>
      )}
    </div>
  )
}
