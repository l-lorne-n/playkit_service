"use client"

import { useState, useEffect } from "react"
import { useTranslations } from "next-intl"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@playkit/ui"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@playkit/ui"
import { Button } from "@playkit/ui"
import { SkeletonRows } from "@playkit/ui"
import { LoadingState } from "@playkit/ui"
import { Badge } from "@playkit/ui"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@playkit/ui"
import { Label } from "@playkit/ui"
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@playkit/ui"
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  ChevronsLeftIcon,
  ChevronsRightIcon,
  HelpCircleIcon,
} from "lucide-react"
import { formatDbTimestamp } from "@/lib/date-utils"

interface UsageRecord {
  id: string
  endpoint_id: string
  created_at: string
  prompt_tokens: number
  completion_tokens: number
  total_tokens: number
  total_cost_usd: number
  model_name?: string
}

interface DashboardDataTableProps {
  gameId: string
}

export function DashboardDataTable({ gameId }: DashboardDataTableProps) {
  const t = useTranslations("dashboard.data")
  const [records, setRecords] = useState<UsageRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [pagination, setPagination] = useState({
    pageIndex: 0,
    pageSize: 10,
  })
  const [totalRecords, setTotalRecords] = useState(0)
  const [userTypeFilter, setUserTypeFilter] = useState<"all" | "developer" | "player">("all")

  // 获取使用记录
  useEffect(() => {
    const fetchRecords = async () => {
      setLoading(true)
      try {
        const offset = pagination.pageIndex * pagination.pageSize
        const params = new URLSearchParams({
          limit: pagination.pageSize.toString(),
          offset: offset.toString(),
        })
        if (userTypeFilter !== "all") {
          params.set("userType", userTypeFilter)
        }
        const response = await fetch(
          `/api/games/${gameId}/usage?${params.toString()}`
        )
        if (response.ok) {
          const data = await response.json()
          setRecords(data.records || [])
          setTotalRecords(data.total || 0)
        }
      } catch (error) {
        console.error("Failed to fetch usage records:", error)
      } finally {
        setLoading(false)
      }
    }

    fetchRecords()
  }, [gameId, pagination.pageIndex, pagination.pageSize, userTypeFilter])

  const totalPages = Math.ceil(totalRecords / pagination.pageSize)
  const canPreviousPage = pagination.pageIndex > 0
  const canNextPage = pagination.pageIndex < totalPages - 1

  const formatDate = (dateString: string) => {
    return formatDbTimestamp(dateString, "zh-CN", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    })
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <div>
            <CardTitle>{t("title")}</CardTitle>
            <CardDescription>{t("description")}</CardDescription>
          </div>
          <div className="flex items-center gap-2">
            <Select
              value={userTypeFilter}
              onValueChange={(value: "all" | "developer" | "player") => {
                setUserTypeFilter(value)
                setPagination({ ...pagination, pageIndex: 0 })
              }}
            >
              <SelectTrigger className="w-32">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t("filterAll")}</SelectItem>
                <SelectItem value="developer">{t("filterDeveloper")}</SelectItem>
                <SelectItem value="player">{t("filterPlayer")}</SelectItem>
              </SelectContent>
            </Select>
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <HelpCircleIcon className="h-4 w-4 text-muted-foreground cursor-help" />
                </TooltipTrigger>
                <TooltipContent className="max-w-xs">
                  <p>{t("filterHint")}</p>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        {loading && records.length === 0 ? (
          <LoadingState loading={loading}>
            <SkeletonRows count={5} height="h-10" />
          </LoadingState>
        ) : records.length === 0 ? (
          <div className="flex items-center justify-center h-48 text-gray-500">
            <p>{t("empty")}</p>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto rounded-lg border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("time")}</TableHead>
                    <TableHead>{t("model")}</TableHead>
                    <TableHead className="text-right">{t("inputTokens")}</TableHead>
                    <TableHead className="text-right">{t("outputTokens")}</TableHead>
                    <TableHead className="text-right">{t("totalTokens")}</TableHead>
                    <TableHead className="text-right">{t("cost")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {records.map((record) => (
                    <TableRow key={record.id}>
                      <TableCell className="text-sm whitespace-nowrap">
                        {formatDate(record.created_at)}
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className="font-mono text-xs">
                          {record.model_name || "N/A"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {Number(record.prompt_tokens || 0).toLocaleString()}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {Number(record.completion_tokens || 0).toLocaleString()}
                      </TableCell>
                      <TableCell className="text-right tabular-nums font-medium">
                        {Number(record.total_tokens || 0).toLocaleString()}
                      </TableCell>
                      <TableCell className="text-right tabular-nums font-medium">
                        ${Number(record.total_cost_usd || 0).toFixed(6)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            {/* Pagination Controls */}
            <div className="flex items-center justify-between px-4 py-4">
              <div className="text-sm text-gray-600">
                {t("showing", {
                  start: pagination.pageIndex * pagination.pageSize + 1,
                  end: Math.min((pagination.pageIndex + 1) * pagination.pageSize, totalRecords),
                  total: totalRecords
                })}
              </div>

              <div className="flex items-center gap-6">
                <div className="flex items-center gap-2">
                  <Label htmlFor="rows-per-page" className="text-sm font-medium whitespace-nowrap">
                    {t("rowsPerPage")}
                  </Label>
                  <Select
                    value={`${pagination.pageSize}`}
                    onValueChange={(value) => {
                      setPagination({
                        ...pagination,
                        pageSize: Number(value),
                        pageIndex: 0,
                      })
                    }}
                  >
                    <SelectTrigger className="h-8 w-20" id="rows-per-page">
                      <SelectValue placeholder={pagination.pageSize} />
                    </SelectTrigger>
                    <SelectContent side="top">
                      {[10, 20, 50, 100].map((pageSize) => (
                        <SelectItem key={pageSize} value={`${pageSize}`}>
                          {pageSize}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="flex items-center gap-2 text-sm font-medium">
                  {t("pageInfo", { current: pagination.pageIndex + 1, total: totalPages })}
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    className="hidden h-8 w-8 p-0 lg:flex"
                    onClick={() => setPagination({ ...pagination, pageIndex: 0 })}
                    disabled={!canPreviousPage}
                  >
                    <span className="sr-only">{t("firstPage")}</span>
                    <ChevronsLeftIcon className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="outline"
                    className="h-8 w-8 p-0"
                    onClick={() =>
                      setPagination({ ...pagination, pageIndex: pagination.pageIndex - 1 })
                    }
                    disabled={!canPreviousPage}
                  >
                    <span className="sr-only">{t("previousPage")}</span>
                    <ChevronLeftIcon className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="outline"
                    className="h-8 w-8 p-0"
                    onClick={() =>
                      setPagination({ ...pagination, pageIndex: pagination.pageIndex + 1 })
                    }
                    disabled={!canNextPage}
                  >
                    <span className="sr-only">{t("nextPage")}</span>
                    <ChevronRightIcon className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="outline"
                    className="hidden h-8 w-8 p-0 lg:flex"
                    onClick={() =>
                      setPagination({ ...pagination, pageIndex: totalPages - 1 })
                    }
                    disabled={!canNextPage}
                  >
                    <span className="sr-only">{t("lastPage")}</span>
                    <ChevronsRightIcon className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  )
}
