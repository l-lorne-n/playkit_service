"use client"

/**
 * 统一钱包面板组件
 *
 * 显示用户USD余额，中国用户显示人民币预估值
 * 支持查看交易记录和充值功能
 */

import { useEffect, useState, useCallback } from "react"
import { useTranslations } from "next-intl"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@playkit/ui"
import { Button } from "@playkit/ui"
import { Badge } from "@playkit/ui"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@playkit/ui"
import {
  Wallet,
  CreditCard,
  TrendingDown,
  TrendingUp,
  RefreshCw,
  History,
  AlertTriangle,
  DollarSign,
  Plus,
  ArrowUpRight,
  ArrowDownRight,
  Bot,
  Gift,
  Settings,
  ChevronLeft,
  ChevronRight,
} from "lucide-react"
import { toast } from "sonner"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@playkit/ui"
import { PlayerRecharge } from "@/components/player-recharge"
import { useRegion } from "@/hooks/use-region"
import { formatDbTimestamp } from "@/lib/date-utils"

// API 响应类型
interface WalletApiResponse {
  id: string
  user_id: string
  balance_usd: string
  total_recharged_usd: string
  total_consumed_usd: string
  is_active: boolean
  balance_display: string
  balance_cny_estimate: string
  created_at: string
  updated_at: string
}

interface TransactionApiResponse {
  id: string
  wallet_id: string
  user_id: string
  transaction_type: 'recharge' | 'consumption' | 'refund' | 'migration' | 'adjustment' | 'gift' | 'daily_bonus'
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

interface WalletStats {
  transactionCount: number
  lastTransactionAt: string | null
}

const PAGE_SIZE = 25

export function WalletDashboard() {
  const t = useTranslations("dashboard.wallet")
  const tc = useTranslations("common")
  const [wallet, setWallet] = useState<WalletApiResponse | null>(null)
  const [stats, setStats] = useState<WalletStats | null>(null)
  const [transactions, setTransactions] = useState<TransactionApiResponse[]>([])
  const [loading, setLoading] = useState(true)
  const [transactionsLoading, setTransactionsLoading] = useState(false)
  const [showRechargeDialog, setShowRechargeDialog] = useState(false)
  const [activeTab, setActiveTab] = useState<string>("all")
  const [showTransactions, setShowTransactions] = useState(false)
  const [pageIndex, setPageIndex] = useState(0)
  const [hasMore, setHasMore] = useState(false)

  // 使用地区检测Hook，用于显示人民币预估值
  const { showCnyEstimate, exchangeRate, loading: regionLoading } = useRegion()

  // 格式化金额显示 - 用于交易记录中的原始金额
  const formatAmountWithCny = useCallback((usdAmount: number, decimals: number = 2): string => {
    const usdStr = `$${Math.abs(usdAmount).toFixed(decimals)}`
    if (showCnyEstimate && exchangeRate) {
      const cnyAmount = Math.abs(usdAmount) * exchangeRate
      return `${usdStr} (约¥${cnyAmount.toFixed(decimals)})`
    }
    return usdStr
  }, [showCnyEstimate, exchangeRate])

  // 获取钱包数据
  const fetchWalletData = useCallback(async () => {
    try {
      setLoading(true)

      const response = await fetch("/api/wallet")
      if (!response.ok) {
        if (response.status === 401) {
          setWallet(null)
          return
        }
        throw new Error("Failed to fetch wallet data")
      }

      const data = await response.json()
      setWallet(data.wallet)
      setStats(data.stats)
    } catch (error) {
      console.error("Failed to fetch wallet data:", error)
      toast.error(t("loadFailed"), { description: t("loadFailedDescription") })
    } finally {
      setLoading(false)
    }
  }, [t])

  // 获取交易记录
  const fetchTransactions = useCallback(async (type?: string, page: number = 0) => {
    try {
      setTransactionsLoading(true)

      const params = new URLSearchParams({
        limit: PAGE_SIZE.toString(),
        offset: (page * PAGE_SIZE).toString()
      })
      if (type && type !== "all") {
        params.set("type", type)
      }

      const response = await fetch(`/api/wallet/transactions?${params}`)
      if (!response.ok) {
        throw new Error("Failed to fetch transactions")
      }

      const data = await response.json()
      setTransactions(data.transactions)
      setHasMore(data.pagination?.hasMore ?? false)
    } catch (error) {
      console.error("Failed to fetch transactions:", error)
      toast.error(t("loadFailed"), { description: t("loadRecordsFailed") })
    } finally {
      setTransactionsLoading(false)
    }
  }, [t])

  useEffect(() => {
    fetchWalletData()
  }, [fetchWalletData])

  // 切换tab时加载交易记录
  const handleTabChange = (value: string) => {
    setActiveTab(value)
    setShowTransactions(true)
    setPageIndex(0)
    fetchTransactions(value, 0)
  }

  // 翻页处理
  const handlePreviousPage = () => {
    if (pageIndex > 0) {
      const newPage = pageIndex - 1
      setPageIndex(newPage)
      fetchTransactions(activeTab, newPage)
    }
  }

  const handleNextPage = () => {
    if (hasMore) {
      const newPage = pageIndex + 1
      setPageIndex(newPage)
      fetchTransactions(activeTab, newPage)
    }
  }

  const handlePurchaseComplete = () => {
    setShowRechargeDialog(false)
    fetchWalletData()
    if (activeTab) {
      setPageIndex(0)
      fetchTransactions(activeTab, 0)
    }
    toast.success(t("rechargeSuccess"), { description: t("balanceUpdated") })
  }

  // 获取交易类型图标
  const getTransactionIcon = (type: string) => {
    switch (type) {
      case 'recharge':
        return <ArrowUpRight className="h-4 w-4 text-green-500" />
      case 'consumption':
        return <Bot className="h-4 w-4 text-blue-500" />
      case 'refund':
        return <ArrowDownRight className="h-4 w-4 text-orange-500" />
      case 'migration':
        return <Settings className="h-4 w-4 text-purple-500" />
      case 'gift':
      case 'daily_bonus':
        return <Gift className="h-4 w-4 text-pink-500" />
      case 'adjustment':
        return <Settings className="h-4 w-4 text-gray-500" />
      default:
        return <CreditCard className="h-4 w-4 text-gray-500" />
    }
  }

  // 获取交易类型标签
  const getTransactionTypeLabel = (type: string) => {
    const labels: Record<string, string> = {
      recharge: '充值',
      consumption: 'API调用',
      refund: '退款',
      migration: '迁移',
      adjustment: '调整',
      gift: '礼品',
      daily_bonus: '每日奖励'
    }
    return labels[type] || type
  }

  // 获取交易类型颜色
  const getTransactionColor = (type: string, amount: number) => {
    if (amount > 0) return 'text-green-600'
    if (amount < 0) return 'text-red-600'
    return 'text-gray-600'
  }

  if (loading || regionLoading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center space-x-2">
            <Wallet className="h-5 w-5 text-blue-600" />
            <span>{t("title")}</span>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-center py-8">
            <RefreshCw className="h-6 w-6 animate-spin text-gray-400" />
          </div>
        </CardContent>
      </Card>
    )
  }

  if (!wallet) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center space-x-2">
            <Wallet className="h-5 w-5 text-gray-400" />
            <span>{t("title")}</span>
          </CardTitle>
          <CardDescription>{t("subtitle")}</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="text-center py-8 text-gray-500">
            <AlertTriangle className="h-12 w-12 mx-auto mb-4 text-gray-300" />
            <p>{t("noAccount")}</p>
            <p className="text-sm mt-2">{t("noAccountDescription")}</p>
          </div>
        </CardContent>
      </Card>
    )
  }

  const balanceUsd = parseFloat(wallet.balance_usd)
  const totalRecharged = parseFloat(wallet.total_recharged_usd)
  const totalConsumed = parseFloat(wallet.total_consumed_usd)

  const balanceColor = balanceUsd > 10 ? "text-green-600" :
    balanceUsd > 1 ? "text-yellow-600" : "text-red-600"

  return (
    <div className="space-y-6">
      {/* 账户概览卡片 */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center space-x-2">
            <Wallet className="h-5 w-5 text-blue-600" />
            <span>{t("title")}</span>
            {wallet.is_active ? (
              <Badge variant="secondary" className="bg-green-100 text-green-700">
                {tc("active")}
              </Badge>
            ) : (
              <Badge variant="destructive">
                {t("suspended")}
              </Badge>
            )}
          </CardTitle>
          <CardDescription>{t("hostedEndpointBilling")}</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {/* 当前余额 */}
            <div className="space-y-2">
              <div className="flex items-center space-x-2">
                <DollarSign className="h-4 w-4 text-gray-500" />
                <span className="text-sm font-medium text-gray-600">{t("balance")}</span>
              </div>
              <div className={`text-2xl font-bold ${balanceColor}`}>
                {wallet.balance_display}
              </div>
              {showCnyEstimate && wallet.balance_cny_estimate && (
                <div className="text-sm text-muted-foreground">
                  {wallet.balance_cny_estimate}
                </div>
              )}
              {balanceUsd <= 1 && (
                <div className="flex items-center space-x-1 text-sm text-amber-600">
                  <AlertTriangle className="h-3 w-3" />
                  <span>{t("lowBalance")}</span>
                </div>
              )}
            </div>

            {/* 累计充值 */}
            <div className="space-y-2">
              <div className="flex items-center space-x-2">
                <TrendingUp className="h-4 w-4 text-green-500" />
                <span className="text-sm font-medium text-gray-600">{t("totalRecharged")}</span>
              </div>
              <div className="text-2xl font-bold text-green-600">
                {formatAmountWithCny(totalRecharged)}
              </div>
            </div>

            {/* 累计消费 */}
            <div className="space-y-2">
              <div className="flex items-center space-x-2">
                <TrendingDown className="h-4 w-4 text-red-500" />
                <span className="text-sm font-medium text-gray-600">{t("totalSpent")}</span>
              </div>
              <div className="text-2xl font-bold text-red-600">
                {formatAmountWithCny(totalConsumed, 4)}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between mt-6 pt-6 border-t">
            <Button
              variant="default"
              size="sm"
              onClick={() => setShowRechargeDialog(true)}
              className="flex items-center space-x-2"
            >
              <Plus className="h-4 w-4" />
              <span>{t("recharge")}</span>
            </Button>
            <div className="flex items-center space-x-3">
              <Button
                variant="outline"
                size="sm"
                onClick={() => handleTabChange("all")}
                className="flex items-center space-x-2"
              >
                <History className="h-4 w-4" />
                <span>{t("viewSpendingRecords")}</span>
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={fetchWalletData}
                className="flex items-center space-x-2"
              >
                <RefreshCw className="h-4 w-4" />
                <span>{t("refresh")}</span>
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* 交易记录卡片 */}
      {showTransactions && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center space-x-2">
              <History className="h-5 w-5 text-sky-600" />
              <span>{t("spendingRecords")}</span>
            </CardTitle>
            <CardDescription>{t("spendingRecordsDescription")}</CardDescription>
          </CardHeader>
          <CardContent>
            <Tabs value={activeTab} onValueChange={handleTabChange}>
              <TabsList className="mb-4">
                <TabsTrigger value="all">{t("tabAll")}</TabsTrigger>
                <TabsTrigger value="consumption">{t("tabConsumption")}</TabsTrigger>
                <TabsTrigger value="recharge">{t("tabRecharge")}</TabsTrigger>
              </TabsList>

              <TabsContent value={activeTab}>
                {transactionsLoading ? (
                  <div className="flex items-center justify-center py-8">
                    <RefreshCw className="h-6 w-6 animate-spin text-gray-400" />
                  </div>
                ) : transactions.length === 0 ? (
                  <div className="text-center py-8 text-gray-500">
                    {t("noSpendingRecords")}
                  </div>
                ) : (
                  <>
                    <div className="space-y-3">
                      {transactions.map((tx) => {
                        const amount = parseFloat(tx.amount_usd)
                        return (
                          <div
                            key={tx.id}
                            className={`flex items-center justify-between p-4 rounded-lg ${
                              amount > 0 ? 'bg-green-50' : 'bg-gray-50'
                            }`}
                          >
                            <div className="flex-1">
                              <div className="flex items-center space-x-2 mb-1">
                                {getTransactionIcon(tx.transaction_type)}
                                <span className="font-medium text-sm">
                                  {tx.description || tx.model_name || getTransactionTypeLabel(tx.transaction_type)}
                                </span>
                                <Badge variant="outline" className="text-xs">
                                  {getTransactionTypeLabel(tx.transaction_type)}
                                </Badge>
                              </div>
                              <div className="text-xs text-gray-500 space-y-1">
                                {tx.total_tokens && (
                                  <div>
                                    Token: {tx.prompt_tokens} + {tx.completion_tokens} = {tx.total_tokens}
                                  </div>
                                )}
                                <div>
                                  {formatDbTimestamp(tx.created_at, "zh-CN")}
                                </div>
                              </div>
                            </div>
                            <div className="text-right">
                              <div className={`text-lg font-bold ${getTransactionColor(tx.transaction_type, amount)}`}>
                                {tx.amount_display}
                              </div>
                              {showCnyEstimate && exchangeRate && (
                                <div className="text-xs text-muted-foreground">
                                  约¥{(Math.abs(amount) * exchangeRate).toFixed(4)}
                                </div>
                              )}
                              <div className="text-xs text-gray-500">
                                {t("balanceLabel")}: ${parseFloat(tx.balance_after_usd).toFixed(6)}
                              </div>
                            </div>
                          </div>
                        )
                      })}
                    </div>

                    {/* 分页控制 */}
                    <div className="flex items-center justify-between pt-4 mt-4 border-t">
                      <div className="text-sm text-gray-500">
                        {t("pageInfo", { page: pageIndex + 1 })}
                      </div>
                      <div className="flex items-center gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={handlePreviousPage}
                          disabled={pageIndex === 0 || transactionsLoading}
                        >
                          <ChevronLeft className="h-4 w-4 mr-1" />
                          {tc("previous")}
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={handleNextPage}
                          disabled={!hasMore || transactionsLoading}
                        >
                          {tc("next")}
                          <ChevronRight className="h-4 w-4 ml-1" />
                        </Button>
                      </div>
                    </div>
                  </>
                )}
              </TabsContent>
            </Tabs>
          </CardContent>
        </Card>
      )}

      {/* 充值对话框 */}
      <Dialog open={showRechargeDialog} onOpenChange={setShowRechargeDialog}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Wallet className="h-5 w-5" />
              钱包充值
            </DialogTitle>
          </DialogHeader>
          <PlayerRecharge onPurchaseComplete={handlePurchaseComplete} />
        </DialogContent>
      </Dialog>
    </div>
  )
}
