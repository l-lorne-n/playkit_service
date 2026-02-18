"use client"

import { useState, useEffect } from "react"
import { Button } from "@playkit/ui"
import { Input } from "@playkit/ui"
import { Label } from "@playkit/ui"
import { Badge } from "@playkit/ui"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@playkit/ui"
import { X, Plus, Calendar, Gamepad2, Bot, Users } from "lucide-react"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@playkit/ui"
import { formatDbTimestamp } from "@/lib/date-utils"

export interface NotificationConditions {
  model_names?: string[]
  game_ids?: string[]
  developer_ids?: string[]
  time_range?: {
    start: string
    end: string
  }
}

interface NotificationConditionsEditorProps {
  value: NotificationConditions
  onChange: (conditions: NotificationConditions) => void
}

export function NotificationConditionsEditor({ value, onChange }: NotificationConditionsEditorProps) {
  const [modelInput, setModelInput] = useState("")
  const [gameInput, setGameInput] = useState("")
  const [developerInput, setDeveloperInput] = useState("")
  const [timeStart, setTimeStart] = useState(value.time_range?.start || "")
  const [timeEnd, setTimeEnd] = useState(value.time_range?.end || "")

  // 初始化时间范围
  useEffect(() => {
    if (value.time_range) {
      setTimeStart(value.time_range.start || "")
      setTimeEnd(value.time_range.end || "")
    }
  }, [value.time_range])

  const addModelName = () => {
    if (!modelInput.trim()) return
    const models = value.model_names || []
    if (!models.includes(modelInput.trim())) {
      onChange({
        ...value,
        model_names: [...models, modelInput.trim()]
      })
    }
    setModelInput("")
  }

  const removeModelName = (model: string) => {
    onChange({
      ...value,
      model_names: (value.model_names || []).filter(m => m !== model)
    })
  }

  const addGameId = () => {
    if (!gameInput.trim()) return
    const games = value.game_ids || []
    if (!games.includes(gameInput.trim())) {
      onChange({
        ...value,
        game_ids: [...games, gameInput.trim()]
      })
    }
    setGameInput("")
  }

  const removeGameId = (gameId: string) => {
    onChange({
      ...value,
      game_ids: (value.game_ids || []).filter(g => g !== gameId)
    })
  }

  const addDeveloperId = () => {
    if (!developerInput.trim()) return
    const developers = value.developer_ids || []
    if (!developers.includes(developerInput.trim())) {
      onChange({
        ...value,
        developer_ids: [...developers, developerInput.trim()]
      })
    }
    setDeveloperInput("")
  }

  const removeDeveloperId = (devId: string) => {
    onChange({
      ...value,
      developer_ids: (value.developer_ids || []).filter(d => d !== devId)
    })
  }

  const updateTimeRange = () => {
    if (timeStart || timeEnd) {
      onChange({
        ...value,
        time_range: {
          start: timeStart,
          end: timeEnd
        }
      })
    } else {
      const { time_range, ...rest } = value
      onChange(rest)
    }
  }

  const clearTimeRange = () => {
    setTimeStart("")
    setTimeEnd("")
    const { time_range, ...rest } = value
    onChange(rest)
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base flex items-center gap-2">
          <Bot className="w-4 h-4" />
          显示条件设置
        </CardTitle>
        <CardDescription>
          设置通知的显示条件。如果不设置任何条件，通知将对所有游戏显示。
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Tabs defaultValue="models" className="w-full">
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
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      addModelName()
                    }
                  }}
                />
                <Button type="button" onClick={addModelName} size="sm">
                  <Plus className="w-4 h-4" />
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">
                只有使用指定模型的游戏才会显示此通知
              </p>
            </div>

            {value.model_names && value.model_names.length > 0 && (
              <div className="space-y-2">
                <Label className="text-xs text-muted-foreground">已添加的模型</Label>
                <div className="flex flex-wrap gap-2">
                  {value.model_names.map((model) => (
                    <Badge key={model} variant="secondary" className="gap-1">
                      <Bot className="w-3 h-3" />
                      {model}
                      <button
                        type="button"
                        onClick={() => removeModelName(model)}
                        className="ml-1 hover:text-destructive"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </Badge>
                  ))}
                </div>
              </div>
            )}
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
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      addGameId()
                    }
                  }}
                />
                <Button type="button" onClick={addGameId} size="sm">
                  <Plus className="w-4 h-4" />
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">
                只有指定的游戏才会显示此通知
              </p>
            </div>

            {value.game_ids && value.game_ids.length > 0 && (
              <div className="space-y-2">
                <Label className="text-xs text-muted-foreground">已添加的游戏</Label>
                <div className="flex flex-wrap gap-2">
                  {value.game_ids.map((gameId) => (
                    <Badge key={gameId} variant="secondary" className="gap-1">
                      <Gamepad2 className="w-3 h-3" />
                      {gameId.substring(0, 8)}...
                      <button
                        type="button"
                        onClick={() => removeGameId(gameId)}
                        className="ml-1 hover:text-destructive"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </Badge>
                  ))}
                </div>
              </div>
            )}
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
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      addDeveloperId()
                    }
                  }}
                />
                <Button type="button" onClick={addDeveloperId} size="sm">
                  <Plus className="w-4 h-4" />
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">
                只有指定开发者的游戏才会显示此通知
              </p>
            </div>

            {value.developer_ids && value.developer_ids.length > 0 && (
              <div className="space-y-2">
                <Label className="text-xs text-muted-foreground">已添加的开发者</Label>
                <div className="flex flex-wrap gap-2">
                  {value.developer_ids.map((devId) => (
                    <Badge key={devId} variant="secondary" className="gap-1">
                      <Users className="w-3 h-3" />
                      {devId.substring(0, 12)}...
                      <button
                        type="button"
                        onClick={() => removeDeveloperId(devId)}
                        className="ml-1 hover:text-destructive"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </Badge>
                  ))}
                </div>
              </div>
            )}
          </TabsContent>

          <TabsContent value="time" className="space-y-4">
            <div className="space-y-2">
              <Label>时间范围</Label>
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
              <p className="text-xs text-muted-foreground">
                只在指定时间范围内显示此通知
              </p>
              <div className="flex gap-2">
                <Button
                  type="button"
                  onClick={updateTimeRange}
                  size="sm"
                  variant="secondary"
                >
                  应用时间范围
                </Button>
                {value.time_range && (
                  <Button
                    type="button"
                    onClick={clearTimeRange}
                    size="sm"
                    variant="outline"
                  >
                    清除时间范围
                  </Button>
                )}
              </div>
            </div>

            {value.time_range && (value.time_range.start || value.time_range.end) && (
              <div className="space-y-2">
                <Label className="text-xs text-muted-foreground">当前时间范围</Label>
                <Badge variant="secondary" className="gap-1">
                  <Calendar className="w-3 h-3" />
                  {value.time_range.start ? formatDbTimestamp(value.time_range.start, 'zh-CN') : '无限制'}
                  {' → '}
                  {value.time_range.end ? formatDbTimestamp(value.time_range.end, 'zh-CN') : '无限制'}
                </Badge>
              </div>
            )}
          </TabsContent>
        </Tabs>

        <div className="mt-4 p-3 bg-muted rounded-md">
          <p className="text-xs text-muted-foreground mb-2">条件说明：</p>
          <ul className="text-xs text-muted-foreground space-y-1 list-disc list-inside">
            <li>所有条件之间是「或」关系：满足任一条件即显示</li>
            <li>同一类型的多个值之间是「或」关系：如模型 A 或模型 B</li>
            <li>不设置任何条件时，通知对所有游戏显示</li>
            <li>时间范围与其他条件独立：在时间范围内 + 满足其他任一条件</li>
          </ul>
        </div>
      </CardContent>
    </Card>
  )
}
