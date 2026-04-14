"use client"

import * as React from "react"
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  Label,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@playkit/ui"
import { Bot, Calendar, Gamepad2, Plus, Users, X } from "lucide-react"
import { formatDbTimestamp } from "@/lib/date-utils"
import type { NotificationConditionsDTO } from "../_types"

type Props = {
  value: NotificationConditionsDTO
  onChange: (conditions: NotificationConditionsDTO) => void
}

export function NotificationConditionsEditor({ value, onChange }: Props) {
  const [modelInput, setModelInput] = React.useState("")
  const [gameInput, setGameInput] = React.useState("")
  const [developerInput, setDeveloperInput] = React.useState("")
  const [timeStart, setTimeStart] = React.useState(
    value.time_range?.start ?? "",
  )
  const [timeEnd, setTimeEnd] = React.useState(value.time_range?.end ?? "")

  React.useEffect(() => {
    setTimeStart(value.time_range?.start ?? "")
    setTimeEnd(value.time_range?.end ?? "")
  }, [value.time_range?.start, value.time_range?.end])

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

  const applyTimeRange = () => {
    if (timeStart || timeEnd) {
      onChange({
        ...value,
        time_range: { start: timeStart, end: timeEnd },
      })
    } else {
      const rest = { ...value }
      delete rest.time_range
      onChange(rest)
    }
  }

  const clearTimeRange = () => {
    setTimeStart("")
    setTimeEnd("")
    const rest = { ...value }
    delete rest.time_range
    onChange(rest)
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base flex items-center gap-2">
          <Bot className="w-4 h-4" />
          显示条件
        </CardTitle>
        <CardDescription>
          不设置任何条件时，通知对所有游戏显示；多个条件之间是「或」关系。
        </CardDescription>
      </CardHeader>
      <CardContent>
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
              <div className="flex gap-2">
                <Input
                  placeholder="输入模型名称，如 gpt-4"
                  value={modelInput}
                  onChange={(e) => setModelInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault()
                      addTo("model_names", modelInput, () => setModelInput(""))
                    }
                  }}
                />
                <Button
                  type="button"
                  size="sm"
                  onClick={() =>
                    addTo("model_names", modelInput, () => setModelInput(""))
                  }
                >
                  <Plus className="w-4 h-4" />
                </Button>
              </div>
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
              <Label>游戏 ID</Label>
              <div className="flex gap-2">
                <Input
                  placeholder="输入游戏 UUID"
                  value={gameInput}
                  onChange={(e) => setGameInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault()
                      addTo("game_ids", gameInput, () => setGameInput(""))
                    }
                  }}
                />
                <Button
                  type="button"
                  size="sm"
                  onClick={() =>
                    addTo("game_ids", gameInput, () => setGameInput(""))
                  }
                >
                  <Plus className="w-4 h-4" />
                </Button>
              </div>
            </div>
            {value.game_ids && value.game_ids.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {value.game_ids.map((id) => (
                  <Badge key={id} variant="secondary" className="gap-1">
                    <Gamepad2 className="w-3 h-3" />
                    {id.slice(0, 8)}…
                    <button
                      type="button"
                      onClick={() => removeFrom("game_ids", id)}
                      className="ml-1 hover:text-destructive"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </Badge>
                ))}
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
                  value={timeStart}
                  onChange={(e) => setTimeStart(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label className="text-xs text-muted-foreground">结束时间</Label>
                <Input
                  type="datetime-local"
                  value={timeEnd}
                  onChange={(e) => setTimeEnd(e.target.value)}
                />
              </div>
            </div>
            <div className="flex gap-2">
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={applyTimeRange}
              >
                应用时间范围
              </Button>
              {value.time_range ? (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={clearTimeRange}
                >
                  清除
                </Button>
              ) : null}
            </div>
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
      </CardContent>
    </Card>
  )
}
