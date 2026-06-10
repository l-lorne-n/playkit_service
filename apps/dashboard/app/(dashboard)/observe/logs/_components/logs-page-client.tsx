"use client"

import * as React from "react"
import { useTranslations } from "next-intl"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import {
  useCommandPaletteExtras,
  type PaletteItem,
} from "@/components/dashboard-shell/command-palette"
import { useScrollToHash } from "@/components/dashboard-shell/use-scroll-to-hash"
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@playkit/ui"
import { EmptyState } from "@playkit/console/components"
import { useAction } from "@playkit/console/hooks"
import {
  ChevronDown,
  ChevronUp,
  Download,
  FileText,
  Search,
} from "lucide-react"
import { cn } from "@playkit/ui"
import type { LogRow, LogsResult, ChannelChoice } from "../_types"
import { exportLogsCsvAction } from "../_actions"

const ACTION_KEYS = [
  "ai_completion",
  "ai_error",
  "image_generation",
  "image_error",
  "audio_transcription",
  "audio_transcription_error",
  "3d_generation",
  "3d_error",
  "ai_tool_completion",
  "ai_structured_output",
  "ai_moderation_blocked",
] as const

type Props = {
  result: LogsResult
}

export function LogsPageClient({ result }: Props) {
  const t = useTranslations("dashboard.logs")
  const tShell = useTranslations("dashboard.shell.sidebar")
  const router = useRouter()
  const pathname = usePathname()
  const params = useSearchParams()

  useScrollToHash()

  const paletteItems = React.useMemo<PaletteItem[]>(() => {
    const group = tShell("observe.logs")
    const parentPath = [tShell("group.observe"), tShell("observe.logs")]
    const mk = (
      slug: string,
      label: string,
      keywords: string[],
    ): PaletteItem => ({
      id: `nav:/observe/logs#${slug}`,
      label,
      group,
      parentPath,
      kind: "navigate",
      keywords,
      onSelect: () => router.push(`/observe/logs#${slug}`),
    })
    return [
      mk("filters", "Filters", ["filter", "filters", "筛选", "过滤"]),
      mk("audit-table", "Audit log table", [
        "logs",
        "audit",
        "日志",
        "审计",
      ]),
    ]
  }, [router, tShell])

  // palette registration: surface Logs sub-sections in Cmd+K
  useCommandPaletteExtras("observe-logs", paletteItems)

  const [expandedId, setExpandedId] = React.useState<string | null>(null)
  const [searchDraft, setSearchDraft] = React.useState(
    result.filters.search,
  )
  const searchTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(
    null,
  )

  const { run: runExport, isPending: isExporting } = useAction(
    exportLogsCsvAction,
    {
      onSuccess(data) {
        const blob = new Blob([data.csv], { type: "text/csv;charset=utf-8" })
        const url = URL.createObjectURL(blob)
        const a = document.createElement("a")
        a.href = url
        a.download = data.filename
        a.click()
        URL.revokeObjectURL(url)
      },
      successToast: (data) =>
        t("export.success", { count: data.rowCount }),
      errorToast: true,
    },
  )

  /* ------------------------------------------------------------------ */
  /*  URL-driven filter helpers                                          */
  /* ------------------------------------------------------------------ */

  const replaceParams = React.useCallback(
    (updates: Record<string, string | null>) => {
      const qs = new URLSearchParams(params.toString())
      for (const [k, v] of Object.entries(updates)) {
        if (v) qs.set(k, v)
        else qs.delete(k)
      }
      // Reset to page 1 on filter change (except explicit page updates)
      if (!("page" in updates)) qs.delete("page")
      router.replace(`${pathname}?${qs.toString()}`, { scroll: false })
    },
    [params, pathname, router],
  )

  const handleChannelChange = React.useCallback(
    (channelId: string) => replaceParams({ channel: channelId }),
    [replaceParams],
  )

  const handleUserIdChange = React.useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const v = e.target.value.trim()
      replaceParams({ userId: v || null })
    },
    [replaceParams],
  )

  const handleActionChange = React.useCallback(
    (v: string) => replaceParams({ action: v === "__all__" ? null : v }),
    [replaceParams],
  )

  const handleSearchChange = React.useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const v = e.target.value
      setSearchDraft(v)
      if (searchTimerRef.current) clearTimeout(searchTimerRef.current)
      searchTimerRef.current = setTimeout(() => {
        replaceParams({ search: v.trim() || null })
      }, 400)
    },
    [replaceParams],
  )

  const handleExport = React.useCallback(() => {
    if (!result.channelId) return
    runExport({
      channelId: result.channelId,
      action: result.filters.action || undefined,
      userId: result.filters.userId || undefined,
      search: result.filters.search || undefined,
    })
  }, [runExport, result.channelId, result.filters])

  /* ------------------------------------------------------------------ */
  /*  Pagination                                                         */
  /* ------------------------------------------------------------------ */

  const totalPages = Math.max(1, Math.ceil(result.total / result.pageSize))
  const from = result.rows.length > 0 ? (result.page - 1) * result.pageSize + 1 : 0
  const to = from + result.rows.length - (result.rows.length > 0 ? 1 : 0)

  /* ------------------------------------------------------------------ */
  /*  Render helpers                                                      */
  /* ------------------------------------------------------------------ */

  const formatTime = (dateString: string) => {
    try {
      return new Date(dateString).toLocaleString()
    } catch {
      return dateString
    }
  }

  const getActionLabel = (action: string) => {
    const key = action as (typeof ACTION_KEYS)[number]
    if (ACTION_KEYS.includes(key as never)) {
      return t(`actions.${key}` as Parameters<typeof t>[0])
    }
    return action
  }

  const getDetailsSummary = (row: LogRow) => {
    if (!row.details || typeof row.details !== "object") return "-"
    const d = row.details as Record<string, unknown>
    const req = d.request as Record<string, unknown> | undefined
    const err = d.error as Record<string, unknown> | undefined
    if (req?.client_model) return String(req.client_model)
    if (err?.message) return String(err.message)
    return "-"
  }

  /* ------------------------------------------------------------------ */
  /*  Markup                                                              */
  /* ------------------------------------------------------------------ */

  return (
    <div className="space-y-4">
      {/* Channel selector */}
      {result.channels.length > 1 && result.channelId && (
        <ChannelSelector
          channels={result.channels}
          currentChannelId={result.channelId}
          onChange={handleChannelChange}
        />
      )}

      <Card id="audit-table">
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2 text-base lg:text-lg">
                <FileText className="h-5 w-5" />
                {t("title")}
              </CardTitle>
              <CardDescription className="text-sm">
                {t("subtitle")}
              </CardDescription>
            </div>
            {result.channelId && (
              <Button
                variant="outline"
                size="sm"
                onClick={handleExport}
                disabled={isExporting || result.rows.length === 0}
              >
                <Download className="mr-2 h-4 w-4" />
                {isExporting ? t("export.exporting") : t("export.csv")}
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent>
          {/* Filter bar */}
          <div id="filters" className="mb-4 flex flex-wrap items-end gap-3">
            <div className="w-48">
              <label className="mb-1 block text-xs font-medium text-muted-foreground">
                {t("filters.userId")}
              </label>
              <Input
                placeholder={t("filters.userIdPlaceholder")}
                defaultValue={result.filters.userId}
                onBlur={handleUserIdChange}
                onKeyDown={(e) => {
                  if (e.key === "Enter") handleUserIdChange(e as unknown as React.ChangeEvent<HTMLInputElement>)
                }}
              />
            </div>
            <div className="w-48">
              <label className="mb-1 block text-xs font-medium text-muted-foreground">
                {t("filters.action")}
              </label>
              <Select
                value={result.filters.action || "__all__"}
                onValueChange={handleActionChange}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__all__">
                    {t("filters.actionAll")}
                  </SelectItem>
                  {ACTION_KEYS.map((ak) => (
                    <SelectItem key={ak} value={ak}>
                      {getActionLabel(ak)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="w-64">
              <label className="mb-1 block text-xs font-medium text-muted-foreground">
                {t("filters.search")}
              </label>
              <div className="relative">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  className="pl-9"
                  placeholder={t("filters.searchPlaceholder")}
                  value={searchDraft}
                  onChange={handleSearchChange}
                />
              </div>
            </div>
          </div>

          {/* Table */}
          {result.rows.length === 0 ? (
            <EmptyState
              icon={<FileText className="h-8 w-8" />}
              title={t("emptyState")}
              description={t("emptyDescription")}
            />
          ) : (
            <>
              <div className="-mx-4 overflow-x-auto rounded-md border sm:mx-0">
                <table className="w-full table-fixed caption-bottom text-sm">
                  <thead className="border-b bg-muted/50">
                    <tr>
                      <th className="h-10 min-w-[140px] px-4 text-left font-medium text-muted-foreground sm:w-[180px]">
                        {t("columns.time")}
                      </th>
                      <th className="h-10 min-w-[120px] px-4 text-left font-medium text-muted-foreground sm:w-[150px]">
                        {t("columns.action")}
                      </th>
                      <th className="h-10 px-4 text-left font-medium text-muted-foreground">
                        {t("columns.details")}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.rows.map((row) => (
                      <React.Fragment key={row.id}>
                        <tr
                          className={cn(
                            "cursor-pointer border-b transition-colors hover:bg-muted/50",
                            expandedId === row.id && "bg-muted/30",
                          )}
                          onClick={() =>
                            setExpandedId(
                              expandedId === row.id ? null : row.id,
                            )
                          }
                        >
                          <td className="px-4 py-2.5 font-mono text-xs">
                            {formatTime(row.createdAt)}
                          </td>
                          <td className="px-4 py-2.5">
                            <Badge
                              variant={
                                row.action.includes("error") ||
                                row.action.includes("blocked")
                                  ? "destructive"
                                  : "default"
                              }
                            >
                              {getActionLabel(row.action)}
                            </Badge>
                          </td>
                          <td className="px-4 py-2.5">
                            <div className="flex items-center justify-between">
                              <span className="max-w-[180px] truncate text-sm text-muted-foreground sm:max-w-[300px]">
                                {getDetailsSummary(row)}
                              </span>
                              <Button variant="ghost" size="sm" className="ml-2 h-7 w-7 p-0">
                                {expandedId === row.id ? (
                                  <ChevronUp className="h-4 w-4" />
                                ) : (
                                  <ChevronDown className="h-4 w-4" />
                                )}
                              </Button>
                            </div>
                          </td>
                        </tr>
                        {expandedId === row.id && (
                          <tr>
                            <td colSpan={3} className="bg-muted/20 px-4 py-3">
                              <pre className="max-h-[300px] overflow-auto rounded bg-muted/50 p-4 text-xs">
                                {JSON.stringify(row.details, null, 2)}
                              </pre>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Pagination */}
              <div className="mt-4 flex items-center justify-between">
                <p className="text-xs text-muted-foreground">
                  {result.filters.search
                    ? // 搜索是在当前页内过滤的，from–to/total 会与实际显示行数不符
                      t("pagination.matchesOnPage", { count: result.rows.length })
                    : t("pagination.showing", {
                        from,
                        to,
                        total: result.total,
                      })}
                </p>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={result.page <= 1}
                    onClick={() =>
                      replaceParams({ page: String(result.page - 1) })
                    }
                  >
                    {t("pagination.previous")}
                  </Button>
                  <span className="text-xs text-muted-foreground">
                    {t("pagination.page", {
                      page: result.page,
                      total: totalPages,
                    })}
                  </span>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={result.page >= totalPages}
                    onClick={() =>
                      replaceParams({ page: String(result.page + 1) })
                    }
                  >
                    {t("pagination.next")}
                  </Button>
                </div>
              </div>

              <p className="mt-3 text-center text-xs text-muted-foreground">
                {t("maxRecords")}
              </p>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/*  Channel selector (inline)                                          */
/* ------------------------------------------------------------------ */

function ChannelSelector({
  channels,
  currentChannelId,
  onChange,
}: {
  channels: ChannelChoice[]
  currentChannelId: string
  onChange: (id: string) => void
}) {
  return (
    <div className="flex items-center gap-2">
      <Select value={currentChannelId} onValueChange={onChange}>
        <SelectTrigger className="w-60">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {channels.map((ch) => (
            <SelectItem key={ch.id} value={ch.id}>
              {ch.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}
