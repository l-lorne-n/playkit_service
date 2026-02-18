"use client"

import { useState, useEffect } from "react"
import { useTranslations } from "next-intl"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@playkit/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@playkit/ui/table"
import { Button } from "@playkit/ui/button"
import { Badge } from "@playkit/ui/badge"
import { SkeletonRows } from "@playkit/ui/skeleton"
import { LoadingState, ErrorState } from "@playkit/ui/loading-state"
import { ChevronDown, ChevronUp, FileText, AlertCircle } from "lucide-react"
import { cn } from "@/lib/utils"

interface Log {
  id: string
  user_id: string
  game_id: string | null
  action: string
  details: any
  ip_address: string | null
  user_agent: string | null
  billed_to: string
  billing_mode: string | null
  created_at: string
}

interface GameLogsSectionProps {
  gameId: string
}

export function GameLogsSection({ gameId }: GameLogsSectionProps) {
  const t = useTranslations("dashboard.logs")
  const [logs, setLogs] = useState<Log[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [expandedLogId, setExpandedLogId] = useState<string | null>(null)

  useEffect(() => {
    async function fetchLogs() {
      try {
        setLoading(true)
        setError(null)
        const response = await fetch(`/api/games/${gameId}/logs`)
        if (!response.ok) {
          throw new Error("Failed to fetch logs")
        }
        const data = await response.json()
        setLogs(data.logs || [])
      } catch (err) {
        console.error("Failed to fetch logs:", err)
        setError(t("loadError"))
      } finally {
        setLoading(false)
      }
    }

    fetchLogs()
  }, [gameId, t])

  const formatTime = (dateString: string) => {
    const date = new Date(dateString)
    return date.toLocaleString()
  }

  const getActionBadge = (action: string) => {
    const isError = action.includes("error")
    const variant = isError ? "destructive" : "default"
    const actionKey = action as keyof typeof actionLabels
    const actionLabels = {
      ai_completion: t("actions.ai_completion"),
      ai_error: t("actions.ai_error"),
      image_generation: t("actions.image_generation"),
      image_error: t("actions.image_error"),
      audio_transcription: t("actions.audio_transcription"),
      audio_transcription_error: t("actions.audio_transcription_error"),
      "3d_generation": t("actions.3d_generation"),
      "3d_error": t("actions.3d_error"),
      ai_tool_completion: t("actions.ai_tool_completion"),
      ai_structured_output: t("actions.ai_structured_output"),
      ai_moderation_blocked: t("actions.ai_moderation_blocked"),
    }
    const label = actionLabels[actionKey] || action
    return <Badge variant={variant}>{label}</Badge>
  }

  const toggleExpanded = (logId: string) => {
    setExpandedLogId(expandedLogId === logId ? null : logId)
  }

  if (loading || error) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileText className="h-5 w-5" />
            {t("title")}
          </CardTitle>
          <CardDescription>{t("subtitle")}</CardDescription>
        </CardHeader>
        <CardContent>
          {error ? (
            <ErrorState
              message={error}
              onRetry={() => {
                setError(null)
                setLoading(true)
                fetch(`/api/games/${gameId}/logs`)
                  .then(res => res.json())
                  .then(data => setLogs(data.logs || []))
                  .catch(() => setError(t("loadError")))
                  .finally(() => setLoading(false))
              }}
            />
          ) : (
            <LoadingState loading={loading}>
              <SkeletonRows count={5} height="h-12" />
            </LoadingState>
          )}
        </CardContent>
      </Card>
    )
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <FileText className="h-5 w-5" />
          {t("title")}
        </CardTitle>
        <CardDescription>{t("subtitle")}</CardDescription>
      </CardHeader>
      <CardContent>
        {logs.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
            <FileText className="h-12 w-12 mb-4 opacity-50" />
            <p className="text-lg font-medium">{t("emptyState")}</p>
            <p className="text-sm">{t("emptyDescription")}</p>
          </div>
        ) : (
          <>
            <div className="rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-[180px]">{t("columns.time")}</TableHead>
                    <TableHead className="w-[150px]">{t("columns.action")}</TableHead>
                    <TableHead>{t("columns.details")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {logs.map((log) => (
                    <>
                      <TableRow
                        key={log.id}
                        className={cn(
                          "cursor-pointer hover:bg-muted/50",
                          expandedLogId === log.id && "bg-muted/30"
                        )}
                        onClick={() => toggleExpanded(log.id)}
                      >
                        <TableCell className="font-mono text-sm">
                          {formatTime(log.created_at)}
                        </TableCell>
                        <TableCell>{getActionBadge(log.action)}</TableCell>
                        <TableCell>
                          <div className="flex items-center justify-between">
                            <span className="text-sm text-muted-foreground truncate max-w-[300px]">
                              {log.details?.request?.client_model || log.details?.error?.message || "-"}
                            </span>
                            <Button variant="ghost" size="sm">
                              {expandedLogId === log.id ? (
                                <ChevronUp className="h-4 w-4" />
                              ) : (
                                <ChevronDown className="h-4 w-4" />
                              )}
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                      {expandedLogId === log.id && (
                        <TableRow key={`${log.id}-expanded`}>
                          <TableCell colSpan={3} className="bg-muted/20">
                            <pre className="text-xs overflow-auto max-h-[300px] p-4 rounded bg-muted/50">
                              {JSON.stringify(log.details, null, 2)}
                            </pre>
                          </TableCell>
                        </TableRow>
                      )}
                    </>
                  ))}
                </TableBody>
              </Table>
            </div>
            <p className="text-xs text-muted-foreground mt-3 text-center">
              {t("maxRecords")}
            </p>
          </>
        )}
      </CardContent>
    </Card>
  )
}
