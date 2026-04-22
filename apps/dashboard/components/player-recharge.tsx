"use client"

/**
 * 统一钱包充值组件
 *
 * 使用新的统一钱包API，统一使用USD计价
 * 使用 Stripe Elements 嵌入式支付表单
 * 中国用户显示人民币预估值（仅显示，不影响实际支付）
 *
 * 新增：支持显示"开发者推荐充值选项"
 * 当 playerToken 带有 game_id 时，可以展示游戏定义的 IAP 商品
 */

import { useState } from "react"
import { useTranslations } from "next-intl"
import { Button } from "@playkit/ui/button"
import { Input } from "@playkit/ui/input"
import { Alert, AlertDescription } from "@playkit/ui/alert"
import { toast } from "sonner"
import { AlertCircle, Loader2, DollarSign, Sparkles, ChevronDown, ChevronUp } from "lucide-react"
import { useRegion, formatAmountWithRegion } from "@/hooks/use-region"
import {
  USD_RECHARGE_PACKAGES,
  RECHARGE_LIMITS,
  validateRechargeAmount,
} from "@/lib/currency-display"
import { StripePaymentUnified } from "@/components/player/stripe-payment-unified"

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

interface PlayerRechargeProps {
  playerToken?: string
  onPurchaseComplete?: () => void
  gameInfo?: GameInfo
  iapProducts?: IapProduct[]
  currencyConfig?: CurrencyConfig
}

type ViewState = 'select' | 'payment'
type RechargeSource = 'platform' | 'developer'

export function PlayerRecharge({
  playerToken,
  onPurchaseComplete,
  gameInfo,
  iapProducts = [],
  currencyConfig
}: PlayerRechargeProps) {
  const t = useTranslations("dashboard.playerRecharge")
  const [selectedPackage, setSelectedPackage] = useState<string>("usd_10")
  const [customAmount, setCustomAmount] = useState<string>("")
  const [viewState, setViewState] = useState<ViewState>('select')
  // 区分选择来源：平台套餐还是开发者商品
  const [rechargeSource, setRechargeSource] = useState<RechargeSource>('platform')
  // 选中的开发者商品
  const [selectedDeveloperProduct, setSelectedDeveloperProduct] = useState<IapProduct | null>(null)
  // 是否展开平台选项
  const [showPlatformOptions, setShowPlatformOptions] = useState(iapProducts.length === 0)

  // 使用地区检测Hook
  const { showCnyEstimate, exchangeRate, loading: regionLoading } = useRegion()

  // 是否有开发者推荐商品
  const hasDeveloperProducts = iapProducts.length > 0

  // 获取当前选择的金额
  const getCurrentAmount = (): number => {
    // 如果选择了开发者商品
    if (rechargeSource === 'developer' && selectedDeveloperProduct) {
      return selectedDeveloperProduct.price_usd
    }

    // 平台套餐
    if (selectedPackage === "custom") {
      const amount = parseFloat(customAmount)
      return !isNaN(amount) ? amount : 0
    }
    const pkg = USD_RECHARGE_PACKAGES.find(p => p.id === selectedPackage)
    return pkg?.amountUsd || 0
  }

  // 选择开发者商品
  const handleSelectDeveloperProduct = (product: IapProduct) => {
    setRechargeSource('developer')
    setSelectedDeveloperProduct(product)
    setSelectedPackage('') // 清除平台选择
  }

  // 选择平台套餐
  const handleSelectPlatformPackage = (packageId: string) => {
    setRechargeSource('platform')
    setSelectedPackage(packageId)
    setSelectedDeveloperProduct(null)
    setCustomAmount("")
  }

  // 选择自定义金额
  const handleSelectCustom = () => {
    setRechargeSource('platform')
    setSelectedPackage("custom")
    setSelectedDeveloperProduct(null)
  }

  // 格式化金额显示
  const formatAmount = (amount: number): string => {
    return formatAmountWithRegion(amount, showCnyEstimate, exchangeRate)
  }

  // 处理开始支付
  const handlePurchase = () => {
    // 如果选择了自定义金额，先验证
    if (selectedPackage === "custom") {
      const amount = parseFloat(customAmount)
      const validation = validateRechargeAmount(amount)
      if (!validation.valid) {
        toast.error(validation.error)
        return
      }
    }

    // 切换到支付视图
    setViewState('payment')
  }

  // 支付成功回调
  const handlePaymentSuccess = () => {
    toast.success(t("rechargeSuccess"))
    if (onPurchaseComplete) {
      onPurchaseComplete()
    }
  }

  // 取消支付
  const handlePaymentCancel = () => {
    setViewState('select')
  }

  const currentAmount = getCurrentAmount()
  // 开发者商品也需要满足最低充值要求
  const isValidAmount = rechargeSource === 'developer'
    ? selectedDeveloperProduct !== null && selectedDeveloperProduct.price_usd >= RECHARGE_LIMITS.minUsd
    : currentAmount >= RECHARGE_LIMITS.minUsd

  if (regionLoading) {
    return (
      <div className="flex items-center justify-center py-8">
        <Loader2 className="h-8 w-8 animate-spin text-gray-400" />
      </div>
    )
  }

  // 支付视图 - 直接渲染 StripePaymentUnified，不添加额外包装
  if (viewState === 'payment') {
    // 如果是开发者商品，使用 custom 模式传入价格
    const paymentPackageId = rechargeSource === 'developer' ? 'custom' : selectedPackage
    const paymentCustomAmount = rechargeSource === 'developer'
      ? selectedDeveloperProduct?.price_usd
      : (selectedPackage === "custom" ? parseFloat(customAmount) : undefined)

    return (
      <StripePaymentUnified
        packageId={paymentPackageId}
        customAmount={paymentCustomAmount}
        playerToken={playerToken}
        showCnyEstimate={showCnyEstimate}
        exchangeRate={exchangeRate ?? undefined}
        onSuccess={handlePaymentSuccess}
        onCancel={handlePaymentCancel}
      />
    )
  }

  // 金额选择视图
  return (
    <div className="space-y-6">
      {/* 开发者推荐充值选项 */}
      {hasDeveloperProducts && (
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-amber-500" />
            <h3 className="font-semibold">
              {gameInfo?.name ? t("developerRecommended", { name: gameInfo.name }) : t("developerRecommendedGeneric")}
            </h3>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
            {iapProducts.map((product, index) => {
              const isSelected = rechargeSource === 'developer' && selectedDeveloperProduct?.id === product.id
              const isFirstProduct = index === 0

              return (
                <Button
                  key={product.id}
                  variant={isSelected ? "default" : "outline"}
                  className={`h-24 flex-col gap-1 relative ${isFirstProduct ? 'ring-2 ring-amber-500' : ''}`}
                  onClick={() => handleSelectDeveloperProduct(product)}
                >
                  {isFirstProduct && (
                    <span className="absolute -top-2 -right-2 bg-amber-500 text-white text-xs px-2 py-0.5 rounded-full">
                      {t("recommended")}
                    </span>
                  )}
                  <span className="font-semibold">{product.name}</span>
                  <span className="text-lg font-bold">${product.price_usd.toFixed(2)}</span>
                  {currencyConfig && (
                    <span className="text-xs opacity-70">
                      {t("receiveCoins", { amount: Math.floor(product.display_amount) })}
                    </span>
                  )}
                  {showCnyEstimate && exchangeRate && (
                    <span className="text-xs opacity-60">
                      约¥{(product.price_usd * exchangeRate).toFixed(0)}
                    </span>
                  )}
                </Button>
              )
            })}
          </div>
        </div>
      )}

      {/* 平台充值选项 */}
      <div className="space-y-4">
        {hasDeveloperProducts ? (
          <Button
            variant="ghost"
            className="w-full flex items-center justify-between text-muted-foreground"
            onClick={() => setShowPlatformOptions(!showPlatformOptions)}
          >
            <span>{t("otherOptions")}</span>
            {showPlatformOptions ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </Button>
        ) : null}

        {(showPlatformOptions || !hasDeveloperProducts) && (
          <div className="space-y-4">
            {/* 套餐选择 */}
            <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
              {USD_RECHARGE_PACKAGES.map((pkg) => {
                const isSelected = rechargeSource === 'platform' && selectedPackage === pkg.id

                return (
                  <Button
                    key={pkg.id}
                    variant={isSelected ? "default" : "outline"}
                    className={`h-20 flex-col gap-1 relative ${pkg.popular && !hasDeveloperProducts ? 'ring-2 ring-primary' : ''}`}
                    onClick={() => handleSelectPlatformPackage(pkg.id)}
                  >
                    {pkg.popular && !hasDeveloperProducts && (
                      <span className="absolute -top-2 -right-2 bg-primary text-primary-foreground text-xs px-2 py-0.5 rounded-full">
                        {t("recommended")}
                      </span>
                    )}
                    <span className="font-semibold text-lg">{pkg.displayName}</span>
                    {showCnyEstimate && exchangeRate && (
                      <span className="text-xs opacity-70">
                        约¥{(pkg.amountUsd * exchangeRate).toFixed(0)}
                      </span>
                    )}
                  </Button>
                )
              })}
            </div>

            {/* 自定义金额 */}
            <div className="space-y-2">
              <Button
                variant={rechargeSource === 'platform' && selectedPackage === "custom" ? "default" : "outline"}
                className="w-full"
                onClick={handleSelectCustom}
              >
                {t("customAmount")}
              </Button>

              {rechargeSource === 'platform' && selectedPackage === "custom" && (
                <div className="space-y-2">
                  <div className="relative">
                    <DollarSign className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                    <Input
                      type="number"
                      min={RECHARGE_LIMITS.minUsd}
                      max={RECHARGE_LIMITS.maxUsd}
                      step="0.01"
                      value={customAmount}
                      onChange={(e) => setCustomAmount(e.target.value)}
                      placeholder={`${RECHARGE_LIMITS.minUsd} - ${RECHARGE_LIMITS.maxUsd}`}
                      className="pl-8"
                    />
                  </div>
                  {customAmount && !isNaN(parseFloat(customAmount)) && showCnyEstimate && exchangeRate && (
                    <p className="text-sm text-muted-foreground">
                      约¥{(parseFloat(customAmount) * exchangeRate).toFixed(2)}
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* 充值摘要 */}
      <div className="border rounded-lg p-4 space-y-3 bg-muted/50">
        {/* 选中的商品名称（开发者商品时显示） */}
        {rechargeSource === 'developer' && selectedDeveloperProduct && (
          <div className="flex justify-between items-center text-sm border-b pb-2">
            <span className="text-muted-foreground">{t("product")}</span>
            <span className="font-medium">{selectedDeveloperProduct.name}</span>
          </div>
        )}

        <div className="flex justify-between items-center">
          <span className="text-muted-foreground">{t("rechargeAmount")}</span>
          <span className="font-semibold text-lg">
            {formatAmount(currentAmount)}
          </span>
        </div>

        <div className="flex justify-between items-center text-sm">
          <span className="text-muted-foreground">{t("balanceReceived")}</span>
          <span className="font-semibold text-green-600">
            +${currentAmount.toFixed(2)}
          </span>
        </div>

        {/* 开发者商品显示游戏币数量 */}
        {rechargeSource === 'developer' && selectedDeveloperProduct && currencyConfig && (
          <div className="flex justify-between items-center text-sm">
            <span className="text-muted-foreground">{t("gameCoins")}</span>
            <span className="font-semibold text-amber-600">
              +{Math.floor(selectedDeveloperProduct.display_amount)}
            </span>
          </div>
        )}
      </div>

      {/* 金额验证提示 */}
      {rechargeSource === 'platform' && selectedPackage === "custom" && currentAmount > 0 && currentAmount < RECHARGE_LIMITS.minUsd && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>
            {t("minAmountError", { min: RECHARGE_LIMITS.minUsd })}
          </AlertDescription>
        </Alert>
      )}

      {rechargeSource === 'platform' && selectedPackage === "custom" && currentAmount > RECHARGE_LIMITS.maxUsd && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>
            {t("maxAmountError", { max: RECHARGE_LIMITS.maxUsd })}
          </AlertDescription>
        </Alert>
      )}

      {/* 充值按钮 */}
      <Button
        className="w-full"
        size="lg"
        onClick={handlePurchase}
        disabled={!isValidAmount}
      >
        {t("confirmRecharge", { amount: formatAmount(currentAmount) })}
      </Button>

      <p className="text-xs text-center text-muted-foreground">
        {showCnyEstimate
          ? t("paymentMethodCn")
          : t("paymentMethodIntl")
        }
      </p>
    </div>
  )
}
