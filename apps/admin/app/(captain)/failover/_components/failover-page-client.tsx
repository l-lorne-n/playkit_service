"use client"

import * as React from "react"
import { useRouter, useSearchParams } from "next/navigation"
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Clock,
  RefreshCw,
  Settings,
  Shield,
  TrendingUp,
  XCircle,
  Zap,
} from "lucide-react"
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  InlineSpinner,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@playkit/ui"
import type { Roles } from "@playkit/auth/types"
import { ConfirmDialog } from "@playkit/console/components"
import { useAction } from "@playkit/console/hooks"
import { formatDbTimestamp } from "@/lib/date-utils"
import type {
  FailoverDashboard,
  ModelTypeKey,
  StatsRange,
} from "../_types"
import { MODEL_TYPES } from "../_types"
import {
  resetCircuitAction,
  setGlobalLastResortEnabledAction,
  setGlobalLastResortSlotAction,
  updateCircuitBreakerAction,
} from "../_actions"

type Props = {
  dashboard: FailoverDashboard
  viewerRole: Roles
}

const MODEL_TYPE_LABEL: Record<ModelTypeKey, string> = {
  text: "文本",
  image: "图像",
  transcription: "语音转文字",
  tts: "文字转语音",
  "3d": "3D",
}

const STATS_RANGE_LABEL: Record<StatsRange, string> = {
  "1h": "最近 1 小时",
  "24h": "最近 24 小时",
  "7d": "最近 7 天",
  "30d": "最近 30 天",
}

const EVENT_TYPE_LABEL: Record<string, string> = {
  provider_failover: "供应商切换",
  model_circuit_open: "熔断触发",
  global_last_resort: "全局兜底",
  all_failed: "全部失败",
}

export function FailoverPageClient({ dashboard }: Props) {
  const router = useRouter()
  const searchParams = useSearchParams()

  const [resetTarget, setResetTarget] = React.useState<string | null>(null)
  const [resetAllOpen, setResetAllOpen] = React.useState(false)
  const [eventSearch, setEventSearch] = React.useState("")
  const [pendingGlrChange, setPendingGlrChange] = React.useState<{
    modelType: ModelTypeKey
    templateId: string | null
  } | null>(null)

  const [cbForm, setCbForm] = React.useState({
    enabled: dashboard.circuitBreakerDb.enabled,
    failureThreshold: dashboard.circuitBreakerDb.failureThreshold,
    resetTimeoutMs: dashboard.circuitBreakerDb.resetTimeoutMs,
    halfOpenMaxAttempts: dashboard.circuitBreakerDb.halfOpenMaxAttempts,
  })

  React.useEffect(() => {
    setCbForm({
      enabled: dashboard.circuitBreakerDb.enabled,
      failureThreshold: dashboard.circuitBreakerDb.failureThreshold,
      resetTimeoutMs: dashboard.circuitBreakerDb.resetTimeoutMs,
      halfOpenMaxAttempts: dashboard.circuitBreakerDb.halfOpenMaxAttempts,
    })
  }, [
    dashboard.circuitBreakerDb.enabled,
    dashboard.circuitBreakerDb.failureThreshold,
    dashboard.circuitBreakerDb.resetTimeoutMs,
    dashboard.circuitBreakerDb.halfOpenMaxAttempts,
  ])

  const cbDirty =
    cbForm.enabled !== dashboard.circuitBreakerDb.enabled ||
    cbForm.failureThreshold !== dashboard.circuitBreakerDb.failureThreshold ||
    cbForm.resetTimeoutMs !== dashboard.circuitBreakerDb.resetTimeoutMs ||
    cbForm.halfOpenMaxAttempts !==
      dashboard.circuitBreakerDb.halfOpenMaxAttempts

  const cbSave = useAction(updateCircuitBreakerAction, {
    successToast: "熔断配置已更新",
    errorToast: true,
  })
  const glrToggle = useAction(setGlobalLastResortEnabledAction, {
    successToast: "全局兜底状态已更新",
    errorToast: true,
  })
  const glrSlot = useAction(setGlobalLastResortSlotAction, {
    successToast: "兜底模型已更新",
    errorToast: true,
  })

  const changeStatsRange = (range: StatsRange) => {
    const next = new URLSearchParams(searchParams.toString())
    next.set("statsRange", range)
    router.replace(`/failover?${next.toString()}`, { scroll: false })
  }

  return (
    <div className="space-y-6">
      <Tabs defaultValue="config" className="w-full">
        <TabsList className="grid w-full grid-cols-3">
          <TabsTrigger value="config">
            <Settings className="mr-2 h-4 w-4" />
            配置
          </TabsTrigger>
          <TabsTrigger value="stats">
            <TrendingUp className="mr-2 h-4 w-4" />
            统计
          </TabsTrigger>
          <TabsTrigger value="events">
            <Activity className="mr-2 h-4 w-4" />
            最近事件
          </TabsTrigger>
        </TabsList>

        <TabsContent value="config" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Shield className="h-5 w-5" />
                熔断器
              </CardTitle>
              <CardDescription>
                连续失败达到阈值后自动将失败模型旁路到兜底模型
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center justify-between">
                <Label>启用熔断</Label>
                <Switch
                  checked={cbForm.enabled}
                  onCheckedChange={(v) =>
                    setCbForm((prev) => ({ ...prev, enabled: v }))
                  }
                  disabled={cbSave.isPending}
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="space-y-2">
                  <Label>失败阈值</Label>
                  <Input
                    type="number"
                    min={1}
                    max={100}
                    value={cbForm.failureThreshold}
                    onChange={(e) =>
                      setCbForm((prev) => ({
                        ...prev,
                        failureThreshold:
                          Number.parseInt(e.target.value, 10) || 1,
                      }))
                    }
                    disabled={cbSave.isPending}
                  />
                  <p className="text-xs text-muted-foreground">
                    触发熔断前连续失败次数
                  </p>
                </div>
                <div className="space-y-2">
                  <Label>半开超时 (ms)</Label>
                  <Input
                    type="number"
                    min={1000}
                    max={600000}
                    step={1000}
                    value={cbForm.resetTimeoutMs}
                    onChange={(e) =>
                      setCbForm((prev) => ({
                        ...prev,
                        resetTimeoutMs:
                          Number.parseInt(e.target.value, 10) || 60000,
                      }))
                    }
                    disabled={cbSave.isPending}
                  />
                  <p className="text-xs text-muted-foreground">
                    熔断后等待多久进入半开
                  </p>
                </div>
                <div className="space-y-2">
                  <Label>半开最大尝试</Label>
                  <Input
                    type="number"
                    min={1}
                    max={10}
                    value={cbForm.halfOpenMaxAttempts}
                    onChange={(e) =>
                      setCbForm((prev) => ({
                        ...prev,
                        halfOpenMaxAttempts:
                          Number.parseInt(e.target.value, 10) || 1,
                      }))
                    }
                    disabled={cbSave.isPending}
                  />
                  <p className="text-xs text-muted-foreground">
                    半开状态中允许的探测次数
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-xs text-muted-foreground">
                  运行时 (Redis) 失败阈值：
                  <strong>
                    {dashboard.circuitBreakerRuntime.failureThreshold}
                  </strong>{" "}
                  · 重置超时：
                  <strong>
                    {dashboard.circuitBreakerRuntime.resetTimeoutMs}
                  </strong>
                  ms
                </span>
                <Button
                  size="sm"
                  onClick={() => {
                    void cbSave.run(cbForm)
                  }}
                  disabled={!cbDirty || cbSave.isPending}
                >
                  {cbSave.isPending ? (
                    <InlineSpinner size="sm" className="mr-2" />
                  ) : null}
                  {cbDirty ? "保存修改" : "无变化"}
                </Button>
              </div>

              {dashboard.openCircuits.length > 0 ? (
                <div className="mt-2 space-y-2 rounded-md border border-destructive/30 bg-destructive/5 p-3">
                  <div className="flex items-center justify-between">
                    <Label className="text-destructive">熔断中的模型</Label>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setResetAllOpen(true)}
                    >
                      全部重置
                    </Button>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {dashboard.openCircuits.map((model) => (
                      <Badge
                        key={model}
                        variant="destructive"
                        className="cursor-pointer font-mono"
                        onClick={() => setResetTarget(model)}
                      >
                        <XCircle className="mr-1 h-3 w-3" />
                        {model}
                      </Badge>
                    ))}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    点击标签即可单独重置
                  </p>
                </div>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Zap className="h-5 w-5" />
                全局兜底模型
              </CardTitle>
              <CardDescription>
                当某类模型所有供应商均失败时回落到该模型
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center justify-between">
                <Label>启用全局兜底</Label>
                <Switch
                  checked={dashboard.globalLastResort.enabled}
                  onCheckedChange={(v) => {
                    void glrToggle.run({ enabled: v })
                  }}
                  disabled={glrToggle.isPending}
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {MODEL_TYPES.map((type) => {
                  const slot = dashboard.globalLastResort.byModelType[type]
                  const templates =
                    dashboard.availableTemplates[type] ?? []
                  return (
                    <div key={type} className="space-y-2">
                      <Label className="flex items-center gap-2">
                        <span>{MODEL_TYPE_LABEL[type]}</span>
                        <span className="text-xs text-muted-foreground">
                          ({type})
                        </span>
                      </Label>
                      <Select
                        value={slot.templateId ?? "none"}
                        disabled={glrSlot.isPending}
                        onValueChange={(value) => {
                          setPendingGlrChange({
                            modelType: type,
                            templateId: value === "none" ? null : value,
                          })
                        }}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="选择兜底模型" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="none">不配置</SelectItem>
                          {templates.map((t) => (
                            <SelectItem key={t.id} value={t.id}>
                              {t.modelName} ({t.provider})
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      {slot.modelName ? (
                        <p className="text-xs text-muted-foreground">
                          当前：{slot.modelName}
                        </p>
                      ) : (
                        <p className="text-xs text-muted-foreground">
                          未配置
                        </p>
                      )}
                    </div>
                  )
                })}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="stats" className="space-y-6">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-medium">故障转移统计</h3>
            <Select
              value={dashboard.statsRange}
              onValueChange={(v) => changeStatsRange(v as StatsRange)}
            >
              <SelectTrigger className="w-40">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(Object.keys(STATS_RANGE_LABEL) as StatsRange[]).map((r) => (
                  <SelectItem key={r} value={r}>
                    {STATS_RANGE_LABEL[r]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            <Card>
              <CardContent className="pt-6">
                <div className="text-2xl font-bold tabular-nums">
                  {dashboard.stats.totalEvents}
                </div>
                <p className="text-sm text-muted-foreground">事件总数</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-6">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-5 w-5 text-green-600" />
                  <span className="text-2xl font-bold tabular-nums">
                    {dashboard.stats.successCount}
                  </span>
                </div>
                <p className="text-sm text-muted-foreground">成功</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-6">
                <div className="flex items-center gap-2">
                  <XCircle className="h-5 w-5 text-destructive" />
                  <span className="text-2xl font-bold tabular-nums">
                    {dashboard.stats.failureCount}
                  </span>
                </div>
                <p className="text-sm text-muted-foreground">失败</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-6">
                <div className="text-2xl font-bold tabular-nums">
                  {dashboard.stats.successRate.toFixed(1)}%
                </div>
                <p className="text-sm text-muted-foreground">成功率</p>
              </CardContent>
            </Card>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Card>
              <CardContent className="pt-6">
                <div className="flex items-center gap-2">
                  <Clock className="h-5 w-5 text-blue-600" />
                  <span className="text-xl font-bold tabular-nums">
                    {Math.round(dashboard.stats.avgLatencyMs)}ms
                  </span>
                </div>
                <p className="text-sm text-muted-foreground">平均延迟</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-6">
                <div className="flex items-center gap-2">
                  <RefreshCw className="h-5 w-5 text-purple-600" />
                  <span className="text-xl font-bold tabular-nums">
                    {dashboard.stats.avgAttempts.toFixed(1)}
                  </span>
                </div>
                <p className="text-sm text-muted-foreground">平均尝试次数</p>
              </CardContent>
            </Card>
          </div>

          {Object.keys(dashboard.stats.byEventType).length > 0 ? (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">按事件类型</CardTitle>
              </CardHeader>
              <CardContent className="flex flex-wrap gap-2">
                {Object.entries(dashboard.stats.byEventType).map(
                  ([type, count]) => (
                    <Badge key={type} variant="secondary">
                      {EVENT_TYPE_LABEL[type] ?? type}: {count}
                    </Badge>
                  ),
                )}
              </CardContent>
            </Card>
          ) : null}

          {dashboard.stats.topFailingModels.length > 0 ? (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <AlertTriangle className="h-4 w-4 text-amber-500" />
                  失败最多的模型
                </CardTitle>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>模型</TableHead>
                      <TableHead>类型</TableHead>
                      <TableHead className="text-right">失败次数</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {dashboard.stats.topFailingModels.map((m, i) => (
                      <TableRow key={`${m.model}-${i}`}>
                        <TableCell className="font-mono">{m.model}</TableCell>
                        <TableCell>
                          <Badge variant="outline">{m.modelType}</Badge>
                        </TableCell>
                        <TableCell className="text-right text-destructive">
                          {m.failures}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          ) : null}
        </TabsContent>

        <TabsContent value="events">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center justify-between">
                <span>最近故障转移事件</span>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => router.refresh()}
                >
                  <RefreshCw className="mr-2 h-4 w-4" />
                  刷新
                </Button>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <Input
                placeholder="按模型名称搜索……"
                value={eventSearch}
                onChange={(e) => setEventSearch(e.target.value)}
                className="max-w-sm"
              />
              <div className="rounded-md border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>时间</TableHead>
                      <TableHead>事件</TableHead>
                      <TableHead>原始模型</TableHead>
                      <TableHead>实际模型</TableHead>
                      <TableHead>尝试</TableHead>
                      <TableHead>延迟</TableHead>
                      <TableHead>状态</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {(() => {
                      const keyword = eventSearch.trim().toLowerCase()
                      const filtered = keyword
                        ? dashboard.events.filter(
                            (e) =>
                              e.originalModel.toLowerCase().includes(keyword) ||
                              e.actualModel.toLowerCase().includes(keyword),
                          )
                        : dashboard.events
                      return filtered.length === 0 ? (
                      <TableRow>
                        <TableCell
                          colSpan={7}
                          className="py-8 text-center text-muted-foreground"
                        >
                          暂无事件记录
                        </TableCell>
                      </TableRow>
                    ) : (
                      filtered.map((event) => (
                        <TableRow key={event.id}>
                          <TableCell className="text-xs text-muted-foreground">
                            {formatDbTimestamp(event.createdAt, "zh-CN")}
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline">
                              {EVENT_TYPE_LABEL[event.eventType] ??
                                event.eventType}
                            </Badge>
                          </TableCell>
                          <TableCell className="font-mono text-sm">
                            {event.originalModel}
                          </TableCell>
                          <TableCell className="font-mono text-sm">
                            {event.actualModel !== event.originalModel ? (
                              <span className="text-primary">
                                {event.actualModel}
                              </span>
                            ) : (
                              event.actualModel
                            )}
                          </TableCell>
                          <TableCell>{event.totalAttempts}</TableCell>
                          <TableCell>{event.totalLatencyMs}ms</TableCell>
                          <TableCell>
                            {event.success ? (
                              <Badge className="bg-green-500 hover:bg-green-500/90">
                                成功
                              </Badge>
                            ) : (
                              <Badge variant="destructive">失败</Badge>
                            )}
                          </TableCell>
                        </TableRow>
                      ))
                    )
                    })()}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {resetTarget ? (
        <ConfirmDialog
          open
          onOpenChange={(o) => !o && setResetTarget(null)}
          title="重置熔断状态"
          description={
            <p>
              确定要重置模型{" "}
              <strong className="font-mono">{resetTarget}</strong>{" "}
              的熔断状态吗？
            </p>
          }
          confirmLabel="重置"
          action={() =>
            resetCircuitAction({ modelName: resetTarget })
          }
          successToast="熔断已重置"
          onSuccess={() => setResetTarget(null)}
        />
      ) : null}

      {resetAllOpen ? (
        <ConfirmDialog
          open
          onOpenChange={setResetAllOpen}
          title="重置全部熔断"
          variant="destructive"
          description={
            <p>
              此操作将清除所有模型的熔断计数与状态，允许所有模型重新接受请求。
            </p>
          }
          confirmLabel="全部重置"
          action={() => resetCircuitAction({ resetAll: true })}
          successToast="已重置全部熔断"
          onSuccess={() => setResetAllOpen(false)}
        />
      ) : null}

      {pendingGlrChange ? (
        <ConfirmDialog
          open
          onOpenChange={(o) => !o && setPendingGlrChange(null)}
          title="切换兜底模型"
          description={
            <p>
              切换兜底模型将立即影响该类型的所有模型流量，确定要继续吗？
            </p>
          }
          confirmLabel="确认切换"
          action={() =>
            setGlobalLastResortSlotAction({
              modelType: pendingGlrChange.modelType,
              templateId: pendingGlrChange.templateId,
            })
          }
          successToast="兜底模型已更新"
          onSuccess={() => setPendingGlrChange(null)}
        />
      ) : null}
    </div>
  )
}
