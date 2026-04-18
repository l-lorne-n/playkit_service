"use client"

/**
 * 统一钱包充值页面
 *
 * 功能：
 * 1. 账户充值 - 通过Stripe支付
 * 2. 礼品码兑换 - 输入礼品码获取积分
 * 3. 游戏推荐充值选项 - 当使用带有 game_id 的 playerToken 访问时显示
 *
 * 使用新的统一钱包API，所有金额以USD计价
 * 中国用户显示人民币预估值（仅显示，不影响实际支付）
 */

import { useState, useEffect } from "react"
import { useSearchParams, useRouter } from "next/navigation"
import { useUser } from "@clerk/nextjs"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@playkit/ui/card"
import { Alert, AlertDescription } from "@playkit/ui/alert"
import { PlayerRecharge } from "@/components/player/player-recharge"
import { GiftCodeRedeem } from "@/components/player/gift-code-redeem"
import { Loader2, AlertCircle, Wallet, Gift, ArrowLeft } from "lucide-react"
import { Button } from "@playkit/ui/button"
import Link from "next/link"
import { useRegion, formatAmountWithRegion } from "@/hooks/use-region"
import { toast } from "sonner"

// 游戏信息类型
interface GameInfo {
  id: string
  name: string
  channel_type: string
  icon_url: string | null
}

// IAP 商品类型
interface IapProduct {
  id: string
  sku: string
  name: string
  description: string | null
  price_usd: number
  credits_amount: number
  display_amount: number
  sort_order: number
}

// 货币配置类型
interface CurrencyConfig {
  usd_to_display_rate: number
}

export default function RechargePage() {
  const searchParams = useSearchParams()
  const router = useRouter()
  const playerToken = searchParams.get('playerToken')
  const gameId = searchParams.get('gameId')  // 新增：从 URL 获取 gameId
  const { user, isLoaded } = useUser()
  const [balance, setBalance] = useState<number | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // 游戏相关状态
  const [gameInfo, setGameInfo] = useState<GameInfo | null>(null)
  const [iapProducts, setIapProducts] = useState<IapProduct[]>([])
  const [currencyConfig, setCurrencyConfig] = useState<CurrencyConfig | null>(null)

  // 使用地区检测Hook
  const { showCnyEstimate, exchangeRate, loading: regionLoading } = useRegion()

  const fetchBalance = async () => {
    // 如果既没有playerToken也没有Clerk用户登录，显示错误
    if (!playerToken && !user) {
      setError("请先登录或使用有效的playerToken")
      setLoading(false)
      return
    }

    try {
      // 使用统一钱包API
      // 如果有 gameId，传递给 API 以获取正确的游戏所有者钱包
      const headers: HeadersInit = playerToken
        ? { 'Authorization': `Bearer ${playerToken}` }
        : {}

      const walletUrl = gameId ? `/api/wallet?gameId=${encodeURIComponent(gameId)}` : '/api/wallet'
      const response = await fetch(walletUrl, { headers })

      if (!response.ok) {
        // 如果是使用playerToken且返回401,说明token过期或无效
        if (playerToken && response.status === 401) {
          console.log('[Recharge] PlayerToken authentication failed (401), falling back to Clerk auth')
          // Fallback: 移除playerToken参数并刷新页面
          router.replace('/recharge')
          return
        }
        throw new Error('获取余额失败')
      }

      const data = await response.json()
      // 统一钱包返回的是USD余额（嵌套在wallet对象中）
      setBalance(Number(data.wallet?.balance_usd) || 0)
      setError(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : '获取余额失败')
    } finally {
      setLoading(false)
    }
  }

  // 获取游戏信息和 IAP 商品
  const fetchGameProducts = async () => {
    if (!playerToken) return

    try {
      const response = await fetch('/api/recharge/game-products', {
        headers: { 'Authorization': `Bearer ${playerToken}` }
      })

      if (!response.ok) return

      const data = await response.json()

      if (data.game) {
        setGameInfo(data.game)
      }

      if (data.products && data.products.length > 0) {
        setIapProducts(data.products)
      }

      if (data.currencyConfig) {
        setCurrencyConfig(data.currencyConfig)
      }
    } catch (err) {
      // 静默失败 - 不影响主要充值流程
      console.error('[Recharge] Failed to fetch game products:', err)
    }
  }

  useEffect(() => {
    if (isLoaded) {
      fetchBalance()
      fetchGameProducts()
    }
  }, [playerToken, user, isLoaded])

  const handlePurchaseComplete = () => {
    // 充值完成后刷新余额
    fetchBalance()
  }

  const handleGiftCodeRedeemSuccess = (amountUsd: number) => {
    // 刷新余额
    fetchBalance()
    toast.success("兑换成功！", { description: `获得了 $${amountUsd}` })
  }

  // 格式化余额显示
  const formatBalance = (amount: number): string => {
    return formatAmountWithRegion(amount, showCnyEstimate, exchangeRate)
  }

  // 等待Clerk加载
  if (!isLoaded || regionLoading) {
    return (
      <div className="container max-w-4xl mx-auto p-6">
        <div className="flex items-center justify-center h-64">
          <Loader2 className="h-8 w-8 animate-spin text-gray-400" />
        </div>
      </div>
    )
  }

  // 检查鉴权：需要playerToken或Clerk用户登录
  if (!playerToken && !user) {
    return (
      <div className="container max-w-4xl mx-auto p-6">
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>
            请先登录或使用有效的playerToken访问此页面。
          </AlertDescription>
        </Alert>
      </div>
    )
  }

  return (
    <div className="container max-w-4xl mx-auto p-6 space-y-6">
      {/* 页头 */}
      <div className="flex items-center gap-4">
        <Link href="/">
          <Button variant="ghost" size="icon">
            <ArrowLeft className="h-4 w-4" />
          </Button>
        </Link>
        <div className="flex-1">
          <div className="flex items-center gap-3">
            <h1 className="text-3xl font-bold">账户充值</h1>
            {gameInfo && (
              <span className="text-sm text-muted-foreground bg-muted px-2 py-1 rounded">
                来自: {gameInfo.name}
              </span>
            )}
          </div>
          <p className="text-muted-foreground mt-2">
            {gameInfo
              ? `为您在 ${gameInfo.name} 的游戏账户充值。充值后的余额可用于所有使用 PlayKit 的游戏。`
              : '本游戏使用PlayKit为你带来AI原生玩法。你可以在下方为您的游戏账户充值，有些游戏也会赠予少量体验金。'
            }
          </p>
        </div>
      </div>

      {/* 当前余额卡片 */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Wallet className="h-5 w-5" />
            当前余额
          </CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex items-center gap-2 text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              加载中...
            </div>
          ) : error ? (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          ) : (
            <div className="text-3xl font-bold text-green-600">
              {balance !== null ? formatBalance(balance) : '$0.00'}
            </div>
          )}
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* 充值卡片 */}
        <Card>
          <CardHeader>
            <CardTitle>充值</CardTitle>
            <CardDescription>
              选择充值金额，通过信用卡完成支付
            </CardDescription>
          </CardHeader>
          <CardContent>
            {error ? (
              <Alert variant="destructive">
                <AlertCircle className="h-4 w-4" />
                <AlertDescription>
                  无法加载充值信息。请稍后重试。
                </AlertDescription>
              </Alert>
            ) : (
              <PlayerRecharge
                playerToken={playerToken || undefined}
                onPurchaseComplete={handlePurchaseComplete}
                gameInfo={gameInfo || undefined}
                iapProducts={iapProducts}
                currencyConfig={currencyConfig || undefined}
              />
            )}
          </CardContent>
        </Card>

        {/* 礼品码兑换卡片 */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Gift className="h-5 w-5 text-purple-500" />
              礼品码兑换
            </CardTitle>
            <CardDescription>
              输入礼品码兑换积分
            </CardDescription>
          </CardHeader>
          <CardContent>
            <GiftCodeRedeem
              onRedeemSuccess={handleGiftCodeRedeemSuccess}
              playerToken={playerToken || undefined}
            />
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
