"use client"

import { Badge } from "@playkit/ui"

export function HealthDistributionBar({
  healthy,
  unhealthy,
}: {
  healthy: number
  unhealthy: number
}) {
  const total = healthy + unhealthy
  if (total === 0) {
    return (
      <div className="h-2 w-full rounded-full bg-muted" title="无 Provider" />
    )
  }
  const healthyPct = (healthy / total) * 100
  return (
    <div className="flex h-2 w-full overflow-hidden rounded-full bg-destructive/30">
      <div
        className="h-full bg-green-500 transition-all"
        style={{ width: `${healthyPct}%` }}
      />
    </div>
  )
}

export function HealthStatusBadge({
  healthy,
  total,
}: {
  healthy: number
  total: number
}) {
  if (total === 0) {
    return <Badge variant="outline">无</Badge>
  }
  const pct = Math.round((healthy / total) * 100)
  const variant =
    pct >= 100 ? "default" : pct >= 50 ? "secondary" : "destructive"
  return <Badge variant={variant}>{pct}%</Badge>
}

export function ProviderHealthIndicator({
  isHealthy,
  failures,
  latency,
}: {
  isHealthy: boolean
  failures: number
  latency: number | null
}) {
  return (
    <div className="flex items-center gap-2 text-xs">
      <span
        className={`inline-block h-2 w-2 rounded-full ${isHealthy ? "bg-green-500" : "bg-destructive"}`}
      />
      <span>{isHealthy ? "健康" : "异常"}</span>
      <span className="text-muted-foreground">失败 {failures}</span>
      {latency !== null && (
        <span className="text-muted-foreground">{latency}ms</span>
      )}
    </div>
  )
}
