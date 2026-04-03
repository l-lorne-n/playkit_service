"use client"

import { useEffect, useState } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@playkit/ui"
import { Button } from "@playkit/ui"
import { Badge } from "@playkit/ui"
import {
  Coins,
  GamepadIcon,
  RefreshCw,
  Clock,
  History,
  TrendingDown,
  TrendingUp,
  Gift,
  Zap,
  CreditCard,
} from "lucide-react"
import { toast } from "sonner"
import { UserNav } from "@/components/user-nav"
import { GiftCodeRedeem } from "@/components/player/gift-code-redeem"
import { CreditPurchase } from "@/components/player/credit-purchase"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@playkit/ui"
import { useUser } from "@clerk/nextjs"
import { useRegion } from "@/hooks/use-region"
import { formatDbTimestamp } from "@/lib/date-utils"

interface UserCredit {
  credits: number
  lastRefreshDate: string
}

interface CreditTransaction {
  id: string
  user_id: string
  amount: number
  transaction_type: string
  description: string
  game_id: string | null
  game_name?: string
  token_id: string | null
  related_data: any
  created_at: string
}

interface PlayerPortalDashboardProps {
  playerToken?: string
}

export function PlayerPortalDashboard({ playerToken }: PlayerPortalDashboardProps) {
  const [userCredits, setUserCredits] = useState<UserCredit | null>(null)
  const [loading, setLoading] = useState(true)
  const [creditTransactions, setCreditTransactions] = useState<CreditTransaction[]>([])
  const [rechargeRecords, setRechargeRecords] = useState<any[]>([])
  const [showTransactions, setShowTransactions] = useState(false)
  const [showRechargeRecords, setShowRechargeRecords] = useState(false)
  const [showPurchase, setShowPurchase] = useState(false)
  const [showDeveloperTip, setShowDeveloperTip] = useState(false)
  const { user } = useUser()

  // 使用地区检测Hook，用于显示人民币预估值
  const { showCnyEstimate, exchangeRate } = useRegion()

  // 格式化价格显示 - USD为主，中国用户显示CNY预估
  const formatPrice = (usdAmount: number, decimals: number = 2): string => {
    const usdStr = `$${usdAmount.toFixed(decimals)}`
    if (showCnyEstimate && exchangeRate) {
      const cnyAmount = usdAmount * exchangeRate
      return `${usdStr} (约¥${cnyAmount.toFixed(decimals)})`
    }
    return usdStr
  }

  useEffect(() => {
    fetchData()
    checkFirstTimeVisit()
  }, [])

  const checkFirstTimeVisit = () => {
    // 检查是否是首次访问playerPortal
    const hasVisited = document.cookie.includes('playerPortal_visited=true')
    
    if (!hasVisited && user?.publicMetadata?.role) {
      const userRole = user.publicMetadata.role as string
      const isDeveloperOrAbove = ['developer', 'maintainer', 'administrator', 'super_admin', 'creator'].includes(userRole)
      
      if (isDeveloperOrAbove) {
        setShowDeveloperTip(true)
        // 设置cookie，标记已访问
        document.cookie = 'playerPortal_visited=true; path=/; max-age=31536000' // 1年
      }
    }
  }

  const fetchData = async () => {
    try {
      setLoading(true)

      // 根据是否有playerToken选择API
      const headers: HeadersInit = playerToken ? { 'Authorization': `Bearer ${playerToken}` } : {}
      const creditsApi = playerToken ? "/api/player/credits" : "/api/user/credits"
      const transactionsApi = playerToken ? "/api/player/credit-transactions?limit=20" : "/api/user/credit-transactions?limit=20"

      // 获取用户credit信息
      const creditsResponse = await fetch(creditsApi, { headers })
      if (creditsResponse.ok) {
        const creditsData = await creditsResponse.json()
        setUserCredits(creditsData)
      }

      // 获取credit交易记录
      const transactionsResponse = await fetch(transactionsApi, { headers })
      if (transactionsResponse.ok) {
        const transactionsData = await transactionsResponse.json()
        setCreditTransactions(transactionsData.transactions)
      }

      // 如果有playerToken，获取充值记录
      if (playerToken) {
        const rechargeResponse = await fetch("/api/player/recharge-records?limit=20", { headers })
        if (rechargeResponse.ok) {
          const rechargeData = await rechargeResponse.json()
          setRechargeRecords(rechargeData.records || [])
        }
      }

    } catch (error) {
      console.error("Failed to fetch data:", error)
      toast.error("加载失败", { description: "无法加载数据，请刷新页面重试" })
    } finally {
      setLoading(false)
    }
  }

  const getNextRefreshDate = () => {
    if (!userCredits?.lastRefreshDate) return "未知"
    const lastRefresh = new Date(userCredits.lastRefreshDate)
    // 每日刷新：下次刷新是明天
    const nextRefresh = new Date(lastRefresh)
    nextRefresh.setDate(lastRefresh.getDate() + 1)
    return nextRefresh.toLocaleDateString("zh-CN")
  }

  const handleGiftCodeRedeemSuccess = (credits: number) => {
    // 刷新用户积分数据
    fetchData()
    toast.success("兑换成功！", { description: `获得了 ${credits} 积分` })
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50">
        <header className="bg-white shadow-sm border-b">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex justify-between items-center py-4">
              <div className="flex items-center space-x-4">
                <GamepadIcon className="h-8 w-8 text-blue-600" />
                <h1 className="text-2xl font-bold text-gray-900">Player Portal</h1>
              </div>
              <UserNav />
            </div>
          </div>
        </header>
        <main className="max-w-7xl mx-auto py-6 px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-center h-64">
            <RefreshCw className="h-8 w-8 animate-spin text-gray-400" />
          </div>
        </main>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white shadow-sm border-b">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center py-4">
            <div className="flex items-center space-x-4">
              <GamepadIcon className="h-8 w-8 text-blue-600" />
              <h1 className="text-2xl font-bold text-gray-900">Player Portal</h1>
            </div>
            <UserNav />
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto py-6 px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Credit信息卡片 */}
          <Card className="lg:col-span-1">
            <CardHeader>
              <CardTitle className="flex items-center space-x-2">
                <Coins className="h-5 w-5 text-yellow-500" />
                <span>我的Credits</span>
              </CardTitle>
              <CardDescription>用于AI服务调用的积分余额</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                <div className="text-center">
                  <div className="text-3xl font-bold text-green-600">
                    {userCredits?.credits ? Number(userCredits.credits).toFixed(1) : "0.0"}
                  </div>
                  <div className="text-sm text-gray-500">可用积分</div>
                </div>
                <div className="flex items-center justify-between text-sm">
                  <span className="text-gray-600">每次调用消耗:</span>
                  <Badge variant="outline">0.1 Credits</Badge>
                </div>
                <div className="flex items-center justify-between text-sm">
                  <span className="text-gray-600">下次刷新:</span>
                  <div className="flex items-center space-x-1">
                    <Clock className="h-4 w-4 text-gray-400" />
                    <span>{getNextRefreshDate()}</span>
                  </div>
                </div>
                <div className="text-xs text-gray-500 bg-gray-50 p-2 rounded">每日自动领取 2 Credits</div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setShowTransactions(!showTransactions)}
                  className="w-full mt-2"
                >
                  <History className="h-4 w-4 mr-2" />
                  {showTransactions ? "隐藏" : "查看"}消费记录
                </Button>
                {playerToken && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setShowRechargeRecords(!showRechargeRecords)}
                    className="w-full mt-2"
                  >
                    <CreditCard className="h-4 w-4 mr-2" />
                    {showRechargeRecords ? "隐藏" : "查看"}充值记录
                  </Button>
                )}
                <Button
                  variant="default"
                  size="sm"
                  onClick={() => {
                    const rechargeUrl = playerToken
                      ? `/recharge?playerToken=${playerToken}`
                      : '/recharge'
                    window.location.href = rechargeUrl
                  }}
                  className="w-full mt-2"
                >
                  <CreditCard className="h-4 w-4 mr-2" />
                  充值积分
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Credit交易记录卡片 */}
          {showTransactions && (
            <Card className="lg:col-span-3">
              <CardHeader>
                <CardTitle className="flex items-center space-x-2">
                  <History className="h-5 w-5 text-blue-500" />
                  <span>Credit交易记录</span>
                </CardTitle>
                <CardDescription>最近的Credit变动记录</CardDescription>
              </CardHeader>
              <CardContent>
                {creditTransactions.length === 0 ? (
                  <div className="text-center py-8 text-gray-500">暂无交易记录</div>
                ) : (
                  <div className="space-y-3 max-h-96 overflow-y-auto">
                    {creditTransactions.map((transaction) => {
                      const isPositive = transaction.amount > 0
                      const getTransactionIcon = () => {
                        switch (transaction.transaction_type) {
                          case "gift_redeem":
                            return <Gift className="h-4 w-4 text-green-500" />
                          case "monthly_refresh":
                            return <RefreshCw className="h-4 w-4 text-blue-500" />
                          case "api_call":
                          case "deduct":
                            return <Zap className="h-4 w-4 text-red-500" />
                          default:
                            return isPositive ? (
                              <TrendingUp className="h-4 w-4 text-green-500" />
                            ) : (
                              <TrendingDown className="h-4 w-4 text-red-500" />
                            )
                        }
                      }

                      return (
                        <div
                          key={transaction.id}
                          className="flex items-center justify-between p-3 bg-gray-50 rounded-lg"
                        >
                          <div className="flex items-center space-x-3">
                            {getTransactionIcon()}
                            <div>
                              <div className="font-medium text-sm">{transaction.description}</div>
                              <div className="text-xs text-gray-500">
                                {formatDbTimestamp(transaction.created_at, "zh-CN")}
                                {transaction.game_name && (
                                  <span className="ml-2 px-2 py-1 bg-blue-100 text-blue-800 rounded text-xs">
                                    {transaction.game_name}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                          <div className={`font-bold ${isPositive ? "text-green-600" : "text-red-600"}`}>
                            {isPositive ? "+" : ""}
                            {Number(transaction.amount).toFixed(1)}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {/* 充值记录卡片 */}
          {showRechargeRecords && playerToken && (
            <Card className="lg:col-span-3">
              <CardHeader>
                <CardTitle className="flex items-center space-x-2">
                  <CreditCard className="h-5 w-5 text-green-500" />
                  <span>充值记录</span>
                </CardTitle>
                <CardDescription>RMB充值到Credits的历史记录</CardDescription>
              </CardHeader>
              <CardContent>
                {rechargeRecords.length === 0 ? (
                  <div className="text-center py-8 text-gray-500">暂无充值记录</div>
                ) : (
                  <div className="space-y-3 max-h-96 overflow-y-auto">
                    {rechargeRecords.map((record: any) => (
                      <div
                        key={record.id}
                        className="flex items-center justify-between p-3 bg-green-50 rounded-lg border border-green-200"
                      >
                        <div className="flex items-center space-x-3">
                          <CreditCard className="h-4 w-4 text-green-600" />
                          <div>
                            <div className="font-medium text-sm">
                              充值 {formatPrice(Number(record.amount))}
                              {record.discount_amount > 0 && (
                                <Badge variant="secondary" className="ml-2 bg-green-200 text-green-800">
                                  优惠 {formatPrice(Number(record.discount_amount))}
                                </Badge>
                              )}
                            </div>
                            <div className="text-xs text-gray-600">
                              {formatDbTimestamp(record.created_at, "zh-CN")}
                              {record.promotion && (
                                <span className="ml-2 text-green-600">
                                  {record.promotion.display_name}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="font-bold text-green-600">
                            +{Number(record.credits_granted).toLocaleString()} Credits
                          </div>
                          <div className="text-xs text-gray-500">
                            {record.payment_method}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {/* Gift Code兑换卡片 */}
          <Card className="lg:col-span-2">
            <GiftCodeRedeem onRedeemSuccess={handleGiftCodeRedeemSuccess} />
          </Card>

          {/* 购买积分卡片 */}
          {showPurchase && (
            <Card className="lg:col-span-3">
              <CardHeader>
                <CardTitle>购买积分</CardTitle>
                <CardDescription>通过安全支付购买更多积分</CardDescription>
              </CardHeader>
              <CardContent>
                <CreditPurchase
                  onPurchaseComplete={() => {
                    fetchData()
                    setShowPurchase(false)
                  }}
                />
              </CardContent>
            </Card>
          )}
        </div>
      </main>

      {/* 开发者身份提示对话框 */}
      <Dialog open={showDeveloperTip} onOpenChange={setShowDeveloperTip}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center space-x-2">
              <GamepadIcon className="h-5 w-5 text-blue-600" />
              <span>欢迎来到Player Portal！</span>
            </DialogTitle>
            <DialogDescription className="text-center py-4">
              <div className="space-y-3">
                <div className="flex items-center justify-center space-x-2">
                  <Badge variant="secondary" className="bg-sky-100 text-sky-700">
                    开发者
                  </Badge>
                  <span className="text-lg">+</span>
                  <Badge variant="secondary" className="bg-blue-100 text-blue-700">
                    玩家
                  </Badge>
                </div>
                <p className="text-sm text-gray-600">
                  您既是开发者，也是玩家！在这里您可以：
                </p>
                <ul className="text-sm text-left space-y-1 text-gray-600">
                  <li>• 查看和管理您的积分</li>
                  <li>• 充值Credits用于AI服务</li>
                  <li>• 兑换礼品码获取积分</li>
                </ul>
              </div>
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-center pt-4">
            <Button onClick={() => setShowDeveloperTip(false)}>
              开始探索
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
