"use client"

import * as React from "react"
import {
  Badge,
  Button,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@playkit/ui"
import { Bot, Calendar, Gamepad2, Plus, Users, X } from "lucide-react"
import { formatDbTimestamp } from "@/lib/date-utils"
import type { NotificationConditionsDTO, GameOption, ModelOption } from "../_types"

type Props = {
  value: NotificationConditionsDTO
  onChange: (conditions: NotificationConditionsDTO) => void
  games: GameOption[]
  models: ModelOption[]
}

export function NotificationConditionsEditor({ value, onChange, games, models }: Props) {
  const [developerInput, setDeveloperInput] = React.useState("")

  const addTo = (
    key: "model_names" | "game_ids" | "developer_ids",
    raw: string,
    reset: () => void,
  ) => {
    const v = raw.trim()
    if (!v) return
    const list = value[key] ?? []
    if (list.includes(v)) {
      reset()
      return
    }
    onChange({ ...value, [key]: [...list, v] })
    reset()
  }

  const removeFrom = (
    key: "model_names" | "game_ids" | "developer_ids",
    v: string,
  ) => {
    const list = value[key] ?? []
    onChange({ ...value, [key]: list.filter((item) => item !== v) })
  }

  const updateTimeField = (field: "start" | "end", v: string) => {
    const current = value.time_range ?? { start: "", end: "" }
    const next = { ...current, [field]: v }
    if (!next.start && !next.end) {
      const rest = { ...value }
      delete rest.time_range
      onChange(rest)
    } else {
      onChange({ ...value, time_range: next })
    }
  }

  const clearTimeRange = () => {
    const rest = { ...value }
    delete rest.time_range
    onChange(rest)
  }

  return (
    <div className="border-t pt-4">
      <div className="mb-4">
        <h4 className="text-base font-semibold flex items-center gap-2">
          <Bot className="w-4 h-4" />
          显示条件
        </h4>
        <p className="text-sm text-muted-foreground mt-1">
          不设置任何条件时，通知对所有游戏显示；多个条件之间是「或」关系。
        </p>
      </div>
      <div>
        <Tabs defaultValue="models">
          <TabsList className="grid w-full grid-cols-4">
            <TabsTrigger value="models" className="text-xs">
              <Bot className="w-3 h-3 mr-1" />
              模型
            </TabsTrigger>
            <TabsTrigger value="games" className="text-xs">
              <Gamepad2 className="w-3 h-3 mr-1" />
              游戏
            </TabsTrigger>
            <TabsTrigger value="developers" className="text-xs">
              <Users className="w-3 h-3 mr-1" />
              开发者
            </TabsTrigger>
            <TabsTrigger value="time" className="text-xs">
              <Calendar className="w-3 h-3 mr-1" />
              时间
            </TabsTrigger>
          </TabsList>

          <TabsContent value="models" className="space-y-4">
            <div className="space-y-2">
              <Label>模型名称</Label>
              <Select
                value=""
                onValueChange={(v) => {
                  if (v) addTo("model_names", v, () => {})
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder="选择模型" />
                </SelectTrigger>
                <SelectContent>
                  {models
                    .filter((m) => !(value.model_names ?? []).includes(m.name))
                    .map((m) => (
                      <SelectItem key={m.name} value={m.name}>
                        {m.name}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                只有使用指定模型的游戏才会显示此通知。
              </p>
            </div>
            {value.model_names && value.model_names.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {value.model_names.map((m) => (
                  <Badge key={m} variant="secondary" className="gap-1">
                    <Bot className="w-3 h-3" />
                    {m}
                    <button
                      type="button"
                      onClick={() => removeFrom("model_names", m)}
                      className="ml-1 hover:text-destructive"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </Badge>
                ))}
              </div>
            ) : null}
          </TabsContent>

          <TabsContent value="games" className="space-y-4">
            <div className="space-y-2">
              <Label>游戏</Label>
              <Select
                value=""
                onValueChange={(v) => {
                  if (v) addTo("game_ids", v, () => {})
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder="选择游戏" />
                </SelectTrigger>
                <SelectContent>
                  {games
                    .filter((g) => !(value.game_ids ?? []).includes(g.id))
                    .map((g) => (
                      <SelectItem key={g.id} value={g.id}>
                        {g.name}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>
            {value.game_ids && value.game_ids.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {value.game_ids.map((id) => {
                  const game = games.find((g) => g.id === id)
                  return (
                    <Badge key={id} variant="secondary" className="gap-1">
                      <Gamepad2 className="w-3 h-3" />
                      {game?.name ?? id.slice(0, 8) + "…"}
                      <button
                        type="button"
                        onClick={() => removeFrom("game_ids", id)}
                        className="ml-1 hover:text-destructive"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </Badge>
                  )
                })}
              </div>
            ) : null}
          </TabsContent>

          <TabsContent value="developers" className="space-y-4">
            <div className="space-y-2">
              <Label>开发者 ID</Label>
              <div className="flex gap-2">
                <Input
                  placeholder="输入开发者用户 ID"
                  value={developerInput}
                  onChange={(e) => setDeveloperInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault()
                      addTo("developer_ids", developerInput, () =>
                        setDeveloperInput(""),
                      )
                    }
                  }}
                />
                <Button
                  type="button"
                  size="sm"
                  onClick={() =>
                    addTo("developer_ids", developerInput, () =>
                      setDeveloperInput(""),
                    )
                  }
                >
                  <Plus className="w-4 h-4" />
                </Button>
              </div>
              <p className="text-xs text-muted-foreground mt-1">输入 Clerk 用户 ID（如 user_xxx）。</p>
            </div>
            {value.developer_ids && value.developer_ids.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {value.developer_ids.map((id) => (
                  <Badge key={id} variant="secondary" className="gap-1">
                    <Users className="w-3 h-3" />
                    {id.slice(0, 12)}…
                    <button
                      type="button"
                      onClick={() => removeFrom("developer_ids", id)}
                      className="ml-1 hover:text-destructive"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </Badge>
                ))}
              </div>
            ) : null}
          </TabsContent>

          <TabsContent value="time" className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label className="text-xs text-muted-foreground">开始时间</Label>
                <Input
                  type="datetime-local"
                  value={value.time_range?.start ?? ""}
                  onChange={(e) => updateTimeField("start", e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label className="text-xs text-muted-foreground">结束时间</Label>
                <Input
                  type="datetime-local"
                  value={value.time_range?.end ?? ""}
                  onChange={(e) => updateTimeField("end", e.target.value)}
                />
              </div>
            </div>
            {value.time_range ? (
              <div className="flex gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={clearTimeRange}
                >
                  清除
                </Button>
              </div>
            ) : null}
            {value.time_range &&
            (value.time_range.start || value.time_range.end) ? (
              <Badge variant="secondary" className="gap-1">
                <Calendar className="w-3 h-3" />
                {value.time_range.start
                  ? formatDbTimestamp(value.time_range.start, "zh-CN")
                  : "无限制"}
                {" → "}
                {value.time_range.end
                  ? formatDbTimestamp(value.time_range.end, "zh-CN")
                  : "无限制"}
              </Badge>
            ) : null}
          </TabsContent>
        </Tabs>
      </div>
    </div>
  )
}
