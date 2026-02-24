"use client"

import { useEffect, useState, useCallback } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Database, HardDrive, Cpu, Sparkles, RefreshCw, Workflow } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"

interface UsageData {
  documents: { count: number }
  blobs: { bytes: number; formattedSize: string }
  workflows: { published: number }
  executions: { count30d: number }
  costs: { last7d: Record<string, number>; totalLast7d: number }
  recentUsage: Array<{
    type: string
    quantity: string
    unit: string
    costUsd: string
    periodStart: string
    periodEnd: string
  }>
}

const MB_API = process.env.NEXT_PUBLIC_MICROBACKEND_URL || ''

/** fetch wrapper that includes credentials for cross-origin Clerk session */
function mbFetch(input: string, init?: RequestInit) {
  return fetch(input, { ...init, credentials: 'include' })
}

export function MicrobackendUsageSection({ gameId }: { gameId: string }) {
  const [data, setData] = useState<UsageData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const fetchUsage = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await mbFetch(`${MB_API}/api/storage/${gameId}/usage`)
      if (!res.ok) throw new Error(`Failed to fetch usage: ${res.status}`)
      const json = await res.json()
      setData(json)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load usage data")
    } finally {
      setLoading(false)
    }
  }, [gameId])

  useEffect(() => {
    fetchUsage()
  }, [fetchUsage])

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">Microbackend Usage</h2>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[...Array(4)].map((_, i) => (
            <Card key={i}>
              <CardHeader className="pb-2">
                <Skeleton className="h-4 w-24" />
              </CardHeader>
              <CardContent>
                <Skeleton className="h-8 w-16 mb-1" />
                <Skeleton className="h-3 w-20" />
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="space-y-4">
        <h2 className="text-lg font-semibold">Microbackend Usage</h2>
        <Card>
          <CardContent className="py-6 text-center">
            <p className="text-sm text-destructive mb-2">{error}</p>
            <Button variant="outline" size="sm" onClick={fetchUsage}>
              <RefreshCw className="h-3.5 w-3.5 mr-1" /> Retry
            </Button>
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">Microbackend Usage</h2>
        <Button variant="ghost" size="icon" className="h-8 w-8" onClick={fetchUsage}>
          <RefreshCw className="h-3.5 w-3.5" />
        </Button>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <UsageCard
          icon={Database}
          title="Documents"
          value={data?.documents.count.toLocaleString() ?? "0"}
          subtitle="Pay-per-use"
        />
        <UsageCard
          icon={HardDrive}
          title="Blob Storage"
          value={data?.blobs.formattedSize ?? "0 B"}
          subtitle="Pay-per-use"
        />
        <UsageCard
          icon={Cpu}
          title="Executions (30d)"
          value={data?.executions.count30d.toLocaleString() ?? "0"}
          subtitle="Pay-per-use"
        />
        <UsageCard
          icon={Workflow}
          title="Published Workflows"
          value={String(data?.workflows.published ?? 0)}
          subtitle="Active endpoints"
        />
      </div>

      {/* Cost summary */}
      {data && data.costs.totalLast7d > 0 ? (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-muted-foreground" />
              Cost Summary (Last 7 Days)
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
              <CostItem label="Documents" value={data.costs.last7d.storage_document ?? 0} />
              <CostItem label="Blob Storage" value={data.costs.last7d.storage_blob ?? 0} />
              <CostItem label="Executions" value={data.costs.last7d.workflow_execution ?? 0} />
              <CostItem label="AI Calls" value={data.costs.last7d.ai_call ?? 0} />
            </div>
            <div className="mt-3 pt-3 border-t flex justify-between items-center">
              <span className="text-sm text-muted-foreground">Total (7d)</span>
              <span className="font-semibold">${data.costs.totalLast7d.toFixed(4)}</span>
            </div>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="py-6 text-center text-sm text-muted-foreground">
            No usage charges recorded yet. Costs will appear here once workflows are executed.
          </CardContent>
        </Card>
      )}
    </div>
  )
}

function UsageCard({ icon: Icon, title, value, subtitle }: {
  icon: React.ComponentType<{ className?: string }>
  title: string
  value: string
  subtitle: string
}) {
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm font-medium flex items-center gap-2">
          <Icon className="h-4 w-4 text-muted-foreground" />
          {title}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="text-2xl font-bold">{value}</div>
        <p className="text-xs text-muted-foreground">{subtitle}</p>
      </CardContent>
    </Card>
  )
}

function CostItem({ label, value }: { label: string; value: number }) {
  return (
    <div>
      <div className="text-muted-foreground">{label}</div>
      <div className="font-medium">${value.toFixed(4)}</div>
    </div>
  )
}
