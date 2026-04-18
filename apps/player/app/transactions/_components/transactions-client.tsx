"use client"

import { useState, useEffect, useCallback } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@playkit/ui/card"
import { Badge } from "@playkit/ui/badge"
import { Button } from "@playkit/ui/button"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@playkit/ui/table"
import { Loader2, Receipt, Inbox } from "lucide-react"
import type { TransactionType } from "@playkit/db"

interface TransactionApiResponse {
  id: string
  wallet_id: string
  user_id: string
  transaction_type: TransactionType
  amount_usd: string
  balance_before_usd: string
  balance_after_usd: string
  amount_display: string
  game_id: string | null
  model_usage_id: string | null
  payment_method: string | null
  model_name: string | null
  provider: string | null
  prompt_tokens: number | null
  completion_tokens: number | null
  total_tokens: number | null
  description: string | null
  created_at: string
}

interface PaginationInfo {
  limit: number
  offset: number
  count: number
  hasMore: boolean
}

const TRANSACTION_TYPE_LABELS: Record<TransactionType, string> = {
  recharge: "充值",
  consumption: "消费",
  refund: "退款",
  migration: "迁移",
  adjustment: "调整",
  gift: "礼品",
  daily_bonus: "每日奖励",
}

const TRANSACTION_TYPE_VARIANTS: Record<TransactionType, "default" | "secondary" | "destructive" | "outline"> = {
  recharge: "default",
  consumption: "destructive",
  refund: "secondary",
  migration: "outline",
  adjustment: "outline",
  gift: "default",
  daily_bonus: "secondary",
}

const PAGE_SIZE = 50

export function TransactionsClient() {
  const [transactions, setTransactions] = useState<TransactionApiResponse[]>([])
  const [pagination, setPagination] = useState<PaginationInfo | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [typeFilter, setTypeFilter] = useState<TransactionType | "">("")

  const fetchTransactions = useCallback(async (offset: number, append: boolean) => {
    if (append) {
      setLoadingMore(true)
    } else {
      setLoading(true)
    }

    try {
      const params = new URLSearchParams({
        limit: String(PAGE_SIZE),
        offset: String(offset),
      })
      if (typeFilter) {
        params.set("type", typeFilter)
      }

      const response = await fetch(`/api/wallet/transactions?${params}`)
      if (!response.ok) {
        throw new Error("获取交易记录失败")
      }

      const data = await response.json()

      if (append) {
        setTransactions((prev) => [...prev, ...data.transactions])
      } else {
        setTransactions(data.transactions)
      }
      setPagination(data.pagination)
      setError(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : "获取交易记录失败")
    } finally {
      setLoading(false)
      setLoadingMore(false)
    }
  }, [typeFilter])

  useEffect(() => {
    fetchTransactions(0, false)
  }, [fetchTransactions])

  const handleLoadMore = () => {
    if (!pagination) return
    fetchTransactions(pagination.offset + pagination.limit, true)
  }

  const handleFilterChange = (type: TransactionType | "") => {
    setTypeFilter(type)
  }

  const formatDate = (dateString: string) => {
    const date = new Date(dateString)
    return date.toLocaleDateString("zh-CN", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    })
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Receipt className="h-5 w-5" />
          交易记录
        </CardTitle>
        <CardDescription>查看您的账户交易历史</CardDescription>
        {/* Type filter */}
        <div className="flex flex-wrap gap-2 pt-2">
          <Badge
            variant={typeFilter === "" ? "default" : "outline"}
            className="cursor-pointer"
            onClick={() => handleFilterChange("")}
          >
            全部
          </Badge>
          {(Object.keys(TRANSACTION_TYPE_LABELS) as TransactionType[]).map((type) => (
            <Badge
              key={type}
              variant={typeFilter === type ? "default" : "outline"}
              className="cursor-pointer"
              onClick={() => handleFilterChange(type)}
            >
              {TRANSACTION_TYPE_LABELS[type]}
            </Badge>
          ))}
        </div>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : error ? (
          <div className="text-center py-12 text-destructive">{error}</div>
        ) : transactions.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
            <Inbox className="h-10 w-10 mb-3" />
            <p>暂无交易记录</p>
          </div>
        ) : (
          <>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>时间</TableHead>
                  <TableHead>类型</TableHead>
                  <TableHead className="text-right">金额</TableHead>
                  <TableHead className="hidden sm:table-cell">说明</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {transactions.map((tx) => {
                  const isPositive = parseFloat(tx.amount_usd) >= 0
                  return (
                    <TableRow key={tx.id}>
                      <TableCell className="whitespace-nowrap text-sm">
                        {formatDate(tx.created_at)}
                      </TableCell>
                      <TableCell>
                        <Badge variant={TRANSACTION_TYPE_VARIANTS[tx.transaction_type]}>
                          {TRANSACTION_TYPE_LABELS[tx.transaction_type] ?? tx.transaction_type}
                        </Badge>
                      </TableCell>
                      <TableCell
                        className={`text-right font-mono whitespace-nowrap ${
                          isPositive ? "text-green-600" : "text-red-600"
                        }`}
                      >
                        {tx.amount_display}
                      </TableCell>
                      <TableCell className="hidden sm:table-cell text-sm text-muted-foreground max-w-[200px] truncate">
                        {tx.description ?? "-"}
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>

            {pagination?.hasMore && (
              <div className="flex justify-center pt-4">
                <Button
                  variant="outline"
                  onClick={handleLoadMore}
                  disabled={loadingMore}
                >
                  {loadingMore ? (
                    <>
                      <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                      加载中...
                    </>
                  ) : (
                    "加载更多"
                  )}
                </Button>
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  )
}
