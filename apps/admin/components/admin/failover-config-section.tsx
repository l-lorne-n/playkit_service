"use client"

import { useCallback, useEffect, useState } from "react"
import { toast } from "sonner"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@playkit/ui"
import { Button } from "@playkit/ui"
import { Badge } from "@playkit/ui"
import { Switch } from "@playkit/ui"
import { Input } from "@playkit/ui"
import { Label } from "@playkit/ui"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@playkit/ui"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@playkit/ui"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@playkit/ui"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@playkit/ui"
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  RefreshCw,
  Settings,
  Shield,
  Zap,
  XCircle,
  Clock,
  TrendingUp,
} from "lucide-react"
import { formatDbTimestamp } from "@/lib/date-utils"

interface GlobalLastResortConfig {
  enabled: boolean
  byModelType: {
    text: { templateId: string | null; modelName: string | null }
    image: { templateId: string | null; modelName: string | null }
    transcription: { templateId: string | null; modelName: string | null }
    "3d": { templateId: string | null; modelName: string | null }
  }
}

interface CircuitBreakerConfig {
  enabled: boolean
  failureThreshold: number
  resetTimeoutMs: number
  halfOpenMaxAttempts: number
}

interface FailoverStats {
  totalEvents: number
  successCount: number
  failureCount: number
  successRate: number
  avgAttempts: number
  avgLatencyMs: number
  byEventType: Record<string, number>
  byErrorCategory: Record<string, number>
  byModelType: Record<string, number>
  topFailingModels: Array<{ model: string; failures: number; modelType: string }>
}

interface FailoverEvent {
  id: string
  requestId: string
  gameId: string
  originalModel: string
  actualModel: string
  modelType: string
  eventType: string
  failedProviders: Array<{
    provider: string
    error: string
    errorCode: string
    latencyMs: number
  }>
  success: boolean
  totalAttempts: number
  totalLatencyMs: number
  createdAt: string
}

interface AvailableTemplate {
  id: string
  model_name: string
  provider: string
}

type TemplatesByType = Record<ModelType, AvailableTemplate[]>

const MODEL_TYPES = ["text", "image", "transcription", "3d"] as const
type ModelType = (typeof MODEL_TYPES)[number]

export function FailoverConfigSection() {
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [statsRange, setStatsRange] = useState<"1h" | "24h" | "7d" | "30d">("24h")

  const [globalLastResort, setGlobalLastResort] = useState<GlobalLastResortConfig | null>(null)
  const [circuitBreaker, setCircuitBreaker] = useState<CircuitBreakerConfig | null>(null)
  const [openCircuits, setOpenCircuits] = useState<string[]>([])
  const [stats, setStats] = useState<FailoverStats | null>(null)
  const [events, setEvents] = useState<FailoverEvent[]>([])
  const [templates, setTemplates] = useState<TemplatesByType>({
    text: [],
    image: [],
    transcription: [],
    "3d": [],
  })

  // Local state for circuit breaker form (to avoid saving on every keystroke)
  const [cbForm, setCbForm] = useState<CircuitBreakerConfig>({
    enabled: false,
    failureThreshold: 5,
    resetTimeoutMs: 60000,
    halfOpenMaxAttempts: 1,
  })
  const [cbFormDirty, setCbFormDirty] = useState(false)

  const fetchData = useCallback(async () => {
    try {
      setLoading(true)
      const res = await fetch(`/api/admin/failover-config?statsRange=${statsRange}`)
      if (!res.ok) throw new Error("Failed to fetch")
      const data = await res.json()

      if (data.config) {
        setGlobalLastResort(data.config.globalLastResort)
        setOpenCircuits(data.config.openCircuits || [])

        // Transform snake_case from API to camelCase for frontend
        const cb = data.config.circuitBreaker
        if (cb) {
          const cbConfig: CircuitBreakerConfig = {
            enabled: cb.enabled ?? false,
            failureThreshold: cb.failure_threshold ?? cb.failureThreshold ?? 5,
            resetTimeoutMs: cb.reset_timeout_ms ?? cb.resetTimeoutMs ?? 60000,
            halfOpenMaxAttempts: cb.half_open_max_attempts ?? cb.halfOpenMaxAttempts ?? 1,
          }
          setCircuitBreaker(cbConfig)
          setCbForm(cbConfig)
          setCbFormDirty(false)
        }
      }
      if (data.stats) setStats(data.stats)
      if (data.events) setEvents(data.events)
      if (data.availableTemplates) setTemplates(data.availableTemplates)
    } catch (error) {
      toast.error("Failed to load failover configuration")
      console.error(error)
    } finally {
      setLoading(false)
    }
  }, [statsRange])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  const updateConfig = async (type: string, data: any) => {
    try {
      setSaving(true)
      const res = await fetch("/api/admin/failover-config", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type, data }),
      })
      if (!res.ok) throw new Error("Failed to update")
      const result = await res.json()

      if (result.config) {
        setGlobalLastResort(result.config.globalLastResort)
        setOpenCircuits(result.config.openCircuits || [])

        // Transform snake_case from API to camelCase for frontend
        const cb = result.config.circuitBreaker
        if (cb) {
          const cbConfig: CircuitBreakerConfig = {
            enabled: cb.enabled ?? false,
            failureThreshold: cb.failure_threshold ?? cb.failureThreshold ?? 5,
            resetTimeoutMs: cb.reset_timeout_ms ?? cb.resetTimeoutMs ?? 60000,
            halfOpenMaxAttempts: cb.half_open_max_attempts ?? cb.halfOpenMaxAttempts ?? 1,
          }
          setCircuitBreaker(cbConfig)
        }
      }

      toast.success("Configuration updated")
    } catch (error) {
      toast.error("Failed to update configuration")
      console.error(error)
    } finally {
      setSaving(false)
    }
  }

  const resetCircuit = async (modelName?: string) => {
    await updateConfig("resetCircuit", modelName ? { modelName } : { resetAll: true })
    toast.success(modelName ? `Reset circuit for ${modelName}` : "Reset all circuits")
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center p-8">
        <RefreshCw className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <Tabs defaultValue="config" className="w-full">
        <TabsList className="grid w-full grid-cols-3">
          <TabsTrigger value="config">
            <Settings className="mr-2 h-4 w-4" />
            Configuration
          </TabsTrigger>
          <TabsTrigger value="stats">
            <TrendingUp className="mr-2 h-4 w-4" />
            Statistics
          </TabsTrigger>
          <TabsTrigger value="events">
            <Activity className="mr-2 h-4 w-4" />
            Recent Events
          </TabsTrigger>
        </TabsList>

        {/* Configuration Tab */}
        <TabsContent value="config" className="space-y-6">
          {/* Circuit Breaker Config */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Shield className="h-5 w-5" />
                Circuit Breaker
              </CardTitle>
              <CardDescription>
                Automatically bypass failing models after consecutive failures
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center justify-between">
                <Label>Enabled</Label>
                <Switch
                  checked={cbForm.enabled}
                  onCheckedChange={(enabled) => {
                    setCbForm((prev) => ({ ...prev, enabled }))
                    setCbFormDirty(true)
                  }}
                  disabled={saving}
                />
              </div>

              <div className="grid grid-cols-3 gap-4">
                <div className="space-y-2">
                  <Label>Failure Threshold</Label>
                  <Input
                    type="number"
                    min={1}
                    max={100}
                    value={cbForm.failureThreshold}
                    onChange={(e) => {
                      const value = parseInt(e.target.value) || 1
                      setCbForm((prev) => ({ ...prev, failureThreshold: value }))
                      setCbFormDirty(true)
                    }}
                    disabled={saving}
                  />
                  <p className="text-xs text-muted-foreground">
                    Failures before circuit opens
                  </p>
                </div>

                <div className="space-y-2">
                  <Label>Reset Timeout (ms)</Label>
                  <Input
                    type="number"
                    min={1000}
                    max={600000}
                    step={1000}
                    value={cbForm.resetTimeoutMs}
                    onChange={(e) => {
                      const value = parseInt(e.target.value) || 60000
                      setCbForm((prev) => ({ ...prev, resetTimeoutMs: value }))
                      setCbFormDirty(true)
                    }}
                    disabled={saving}
                  />
                  <p className="text-xs text-muted-foreground">
                    Time before half-open test
                  </p>
                </div>

                <div className="space-y-2">
                  <Label>Half-Open Attempts</Label>
                  <Input
                    type="number"
                    min={1}
                    max={10}
                    value={cbForm.halfOpenMaxAttempts}
                    onChange={(e) => {
                      const value = parseInt(e.target.value) || 1
                      setCbForm((prev) => ({ ...prev, halfOpenMaxAttempts: value }))
                      setCbFormDirty(true)
                    }}
                    disabled={saving}
                  />
                  <p className="text-xs text-muted-foreground">
                    Test requests in half-open
                  </p>
                </div>
              </div>

              {/* Save Button */}
              <div className="flex justify-end pt-2">
                <Button
                  onClick={async () => {
                    await updateConfig("circuitBreaker", cbForm)
                    setCbFormDirty(false)
                  }}
                  disabled={!cbFormDirty || saving}
                >
                  {saving ? (
                    <RefreshCw className="mr-2 h-4 w-4 animate-spin" />
                  ) : null}
                  {cbFormDirty ? "Save Changes" : "No Changes"}
                </Button>
              </div>

              {/* Open Circuits */}
              {openCircuits.length > 0 && (
                <div className="mt-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <Label className="text-destructive">Open Circuits</Label>
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button variant="outline" size="sm" disabled={saving}>
                          Reset All
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>Reset All Circuits?</AlertDialogTitle>
                          <AlertDialogDescription>
                            This will reset all open circuits and allow requests to
                            all models again.
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>Cancel</AlertDialogCancel>
                          <AlertDialogAction onClick={() => resetCircuit()}>
                            Reset All
                          </AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {openCircuits.map((model) => (
                      <Badge
                        key={model}
                        variant="destructive"
                        className="cursor-pointer"
                        onClick={() => resetCircuit(model)}
                      >
                        <XCircle className="mr-1 h-3 w-3" />
                        {model}
                      </Badge>
                    ))}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Global Last Resort Config */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Zap className="h-5 w-5" />
                Global Last Resort
              </CardTitle>
              <CardDescription>
                Fallback models when all providers for a model type fail
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center justify-between">
                <Label>Enabled</Label>
                <Switch
                  checked={globalLastResort?.enabled ?? false}
                  onCheckedChange={(enabled) =>
                    updateConfig("globalLastResort", { enabled })
                  }
                  disabled={saving}
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                {MODEL_TYPES.map((type) => {
                  const config = globalLastResort?.byModelType?.[type]
                  const availableForType = templates[type] || []

                  return (
                    <div key={type} className="space-y-2">
                      <Label className="capitalize">{type} Fallback</Label>
                      <Select
                        value={config?.templateId || "none"}
                        onValueChange={(value) =>
                          updateConfig("globalLastResort", {
                            modelType: type,
                            templateId: value === "none" ? null : value,
                          })
                        }
                        disabled={saving}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="Select fallback model" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="none">No fallback</SelectItem>
                          {availableForType.map((t) => (
                            <SelectItem key={t.id} value={t.id}>
                              {t.model_name} ({t.provider})
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      {config?.modelName && (
                        <p className="text-xs text-muted-foreground">
                          Current: {config.modelName}
                        </p>
                      )}
                    </div>
                  )
                })}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Statistics Tab */}
        <TabsContent value="stats" className="space-y-6">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-medium">Failover Statistics</h3>
            <Select
              value={statsRange}
              onValueChange={(v) => setStatsRange(v as typeof statsRange)}
            >
              <SelectTrigger className="w-32">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="1h">Last 1h</SelectItem>
                <SelectItem value="24h">Last 24h</SelectItem>
                <SelectItem value="7d">Last 7d</SelectItem>
                <SelectItem value="30d">Last 30d</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Summary Cards */}
          <div className="grid grid-cols-4 gap-4">
            <Card>
              <CardContent className="pt-6">
                <div className="text-2xl font-bold">{stats?.totalEvents ?? 0}</div>
                <p className="text-sm text-muted-foreground">Total Events</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-6">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-5 w-5 text-green-500" />
                  <span className="text-2xl font-bold">{stats?.successCount ?? 0}</span>
                </div>
                <p className="text-sm text-muted-foreground">Successful</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-6">
                <div className="flex items-center gap-2">
                  <XCircle className="h-5 w-5 text-red-500" />
                  <span className="text-2xl font-bold">{stats?.failureCount ?? 0}</span>
                </div>
                <p className="text-sm text-muted-foreground">Failed</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-6">
                <div className="text-2xl font-bold">
                  {stats?.successRate?.toFixed(1) ?? 0}%
                </div>
                <p className="text-sm text-muted-foreground">Success Rate</p>
              </CardContent>
            </Card>
          </div>

          {/* Metrics Cards */}
          <div className="grid grid-cols-2 gap-4">
            <Card>
              <CardContent className="pt-6">
                <div className="flex items-center gap-2">
                  <Clock className="h-5 w-5 text-blue-500" />
                  <span className="text-xl font-bold">
                    {stats?.avgLatencyMs?.toFixed(0) ?? 0}ms
                  </span>
                </div>
                <p className="text-sm text-muted-foreground">Avg Latency</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-6">
                <div className="flex items-center gap-2">
                  <RefreshCw className="h-5 w-5 text-purple-500" />
                  <span className="text-xl font-bold">
                    {stats?.avgAttempts?.toFixed(1) ?? 0}
                  </span>
                </div>
                <p className="text-sm text-muted-foreground">Avg Attempts</p>
              </CardContent>
            </Card>
          </div>

          {/* By Event Type */}
          {stats?.byEventType && Object.keys(stats.byEventType).length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">By Event Type</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="flex flex-wrap gap-2">
                  {Object.entries(stats.byEventType).map(([type, count]) => (
                    <Badge key={type} variant="secondary">
                      {type}: {count}
                    </Badge>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}

          {/* Top Failing Models */}
          {stats?.topFailingModels && stats.topFailingModels.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 text-yellow-500" />
                  Top Failing Models
                </CardTitle>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Model</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead className="text-right">Failures</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {stats.topFailingModels.map((model, i) => (
                      <TableRow key={i}>
                        <TableCell className="font-medium">{model.model}</TableCell>
                        <TableCell>
                          <Badge variant="outline">{model.modelType}</Badge>
                        </TableCell>
                        <TableCell className="text-right text-destructive">
                          {model.failures}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        {/* Events Tab */}
        <TabsContent value="events">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center justify-between">
                <span>Recent Failover Events</span>
                <Button variant="outline" size="sm" onClick={fetchData}>
                  <RefreshCw className="mr-2 h-4 w-4" />
                  Refresh
                </Button>
              </CardTitle>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Time</TableHead>
                    <TableHead>Event</TableHead>
                    <TableHead>Original Model</TableHead>
                    <TableHead>Actual Model</TableHead>
                    <TableHead>Attempts</TableHead>
                    <TableHead>Latency</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {events.map((event) => (
                    <TableRow key={event.id}>
                      <TableCell className="text-xs text-muted-foreground">
                        {formatDbTimestamp(event.createdAt, "zh-CN")}
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline">{event.eventType}</Badge>
                      </TableCell>
                      <TableCell className="font-mono text-sm">
                        {event.originalModel}
                      </TableCell>
                      <TableCell className="font-mono text-sm">
                        {event.actualModel !== event.originalModel ? (
                          <span className="text-blue-600">{event.actualModel}</span>
                        ) : (
                          event.actualModel
                        )}
                      </TableCell>
                      <TableCell>{event.totalAttempts}</TableCell>
                      <TableCell>{event.totalLatencyMs}ms</TableCell>
                      <TableCell>
                        {event.success ? (
                          <Badge className="bg-green-500">Success</Badge>
                        ) : (
                          <Badge variant="destructive">Failed</Badge>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                  {events.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={7} className="text-center text-muted-foreground">
                        No failover events recorded
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  )
}
