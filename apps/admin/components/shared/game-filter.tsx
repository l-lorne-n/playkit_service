"use client"

import * as React from "react"
import {
  Button,
  InlineSpinner,
  Input,
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@playkit/ui"
import { ChevronsUpDown, Gamepad2, X } from "lucide-react"
import { searchGamesAction } from "@/app/(captain)/games/_actions"

type GameLite = { id: string; name: string }

type Props = {
  selectedId: string
  /** 已选游戏名（由上层解析；未知时回退显示 id 前缀）。 */
  selectedName?: string | null
  onSelect: (game: GameLite | null) => void
  className?: string
  /**
   * "filter"（默认）：单选筛选器，未选时显示「全部游戏」、可清除。
   * "add"：用于多选添加场景，触发器恒显示 placeholder，不保留单个选中态。
   */
  mode?: "filter" | "add"
  placeholder?: string
}

/**
 * 防抖搜索式游戏筛选器（popover combobox）。替代会拉全量游戏的下拉菜单——
 * 平台游戏数以千计，必须按需搜索。
 */
export function GameFilter({
  selectedId,
  selectedName,
  onSelect,
  className,
  mode = "filter",
  placeholder,
}: Props) {
  const [open, setOpen] = React.useState(false)
  const [query, setQuery] = React.useState("")
  const [rows, setRows] = React.useState<GameLite[]>([])
  const [loading, setLoading] = React.useState(false)
  const [localName, setLocalName] = React.useState<string | null>(
    selectedName ?? null,
  )

  React.useEffect(() => setLocalName(selectedName ?? null), [selectedName])

  React.useEffect(() => {
    const q = query.trim()
    if (q.length < 2) {
      setRows([])
      setLoading(false)
      return
    }
    setLoading(true)
    let cancelled = false
    const t = setTimeout(() => {
      searchGamesAction(q).then((res) => {
        if (cancelled) return
        setRows(res.ok ? res.data : [])
        setLoading(false)
      })
    }, 300)
    return () => {
      cancelled = true
      clearTimeout(t)
    }
  }, [query])

  const label =
    mode === "add"
      ? placeholder ?? "添加游戏…"
      : selectedId
        ? localName ?? `${selectedId.slice(0, 8)}…`
        : "全部游戏"

  const clear = () => {
    onSelect(null)
    setLocalName(null)
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          className={`h-8 w-44 justify-between text-xs ${className ?? ""}`}
        >
          <span className="flex min-w-0 items-center gap-1">
            <Gamepad2 className="h-3 w-3 shrink-0" />
            <span className="truncate">{label}</span>
          </span>
          {selectedId ? (
            <X
              className="h-3 w-3 shrink-0 opacity-60 hover:opacity-100"
              onClick={(e) => {
                e.stopPropagation()
                clear()
              }}
            />
          ) : (
            <ChevronsUpDown className="h-3 w-3 shrink-0 opacity-60" />
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-64 p-2" align="start">
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="按游戏名 / ID 搜索……"
          className="h-8 text-xs"
          autoFocus
        />
        <div className="mt-2 max-h-56 overflow-y-auto">
          {selectedId ? (
            <button
              type="button"
              className="w-full rounded px-2 py-1.5 text-left text-xs text-muted-foreground hover:bg-muted"
              onClick={() => {
                clear()
                setOpen(false)
              }}
            >
              清除（全部游戏）
            </button>
          ) : null}
          {loading ? (
            <div className="flex items-center gap-2 px-2 py-2 text-xs text-muted-foreground">
              <InlineSpinner size="sm" />
              搜索中……
            </div>
          ) : rows.length > 0 ? (
            <ul className="divide-y">
              {rows.map((g) => (
                <li key={g.id}>
                  <button
                    type="button"
                    className="flex w-full flex-col rounded px-2 py-1.5 text-left hover:bg-muted"
                    onClick={() => {
                      onSelect(g)
                      setLocalName(g.name)
                      setQuery("")
                      setOpen(false)
                    }}
                  >
                    <span className="truncate text-xs font-medium">
                      {g.name}
                    </span>
                    <span className="truncate font-mono text-[10px] text-muted-foreground">
                      {g.id}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : query.trim().length >= 2 ? (
            <div className="px-2 py-2 text-xs text-muted-foreground">
              无匹配游戏
            </div>
          ) : (
            <div className="px-2 py-2 text-xs text-muted-foreground">
              输入至少 2 个字符搜索
            </div>
          )}
        </div>
      </PopoverContent>
    </Popover>
  )
}
