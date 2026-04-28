"use client"

import { useState, useEffect } from "react"
import { Button } from "@playkit/ui/button"
import { Input } from "@playkit/ui/input"
import { Badge } from "@playkit/ui/badge"
import { Alert, AlertDescription } from "@playkit/ui/alert"
import { CREDIT_PACKAGES } from "@/lib/stripe"
import { toast } from "sonner"
import { Tag, AlertCircle, Loader2, ArrowLeft } from "lucide-react"
import { StripePayment } from "@/components/player/stripe-payment-form"
import { useTranslations } from "next-intl"

interface CreditPurchaseProps {
  onPurchaseComplete?: () => void
}

interface Promotion {
  id: string
  name: string
  display_name: string
  description: string | null
  promotion_type: string
  discountAmount: number
  finalAmount: number
}

type ViewState = 'select' | 'payment'

export function CreditPurchase({ onPurchaseComplete }: CreditPurchaseProps) {
  const t = useTranslations("dashboard.account.creditPurchase")
  const [selectedPackage, setSelectedPackage] = useState<string>("credits_100")
  const [customAmount, setCustomAmount] = useState<string>("")
  const [loading, setLoading] = useState(false)
  const [availablePromotion, setAvailablePromotion] = useState<Promotion | null>(null)
  const [checkingPromotion, setCheckingPromotion] = useState(false)
  const [viewState, setViewState] = useState<ViewState>('select')

  // 检查可用的充值活动
  useEffect(() => {
    const checkAvailablePromotions = async () => {
      const amount = selectedPackage === "custom"
        ? parseFloat(customAmount)
        : CREDIT_PACKAGES.find(pkg => pkg.id === selectedPackage)?.credits || 0

      if (amount < 10) return

      setCheckingPromotion(true)
      try {
        const response = await fetch(`/api/recharge-promotions/available?amount=${amount}`)
        if (response.ok) {
          const data = await response.json()
          // 取第一个可用的优惠（已按优惠力度排序）
          setAvailablePromotion(data.promotions?.[0] || null)
        }
      } catch (error) {
        console.error('Error checking promotions:', error)
      } finally {
        setCheckingPromotion(false)
      }
    }

    checkAvailablePromotions()
  }, [selectedPackage, customAmount])

  const handlePurchase = () => {
    // 验证自定义金额
    if (selectedPackage === "custom") {
      const amount = parseFloat(customAmount)
      if (isNaN(amount) || amount < 10 || amount > 10000) {
        toast.error(t("invalidAmount"))
        return
      }
    }

    // 切换到支付视图
    setViewState('payment')
  }

  const handlePaymentSuccess = () => {
    toast.success(t("rechargeSuccess"))
    if (onPurchaseComplete) {
      onPurchaseComplete()
    }
  }

  const handlePaymentCancel = () => {
    setViewState('select')
  }

  const getDisplayAmount = () => {
    if (selectedPackage === "custom") {
      const amount = parseFloat(customAmount)
      return !isNaN(amount) && amount > 0 ? `$${amount}` : "$0"
    }
    const selectedAmount = CREDIT_PACKAGES.find(pkg => pkg.id === selectedPackage)
    return selectedAmount?.name || "$100"
  }

  const getCurrentAmount = () => {
    if (selectedPackage === "custom") {
      const amount = parseFloat(customAmount)
      return !isNaN(amount) && amount > 0 ? amount : 0
    }
    const selectedAmount = CREDIT_PACKAGES.find(pkg => pkg.id === selectedPackage)
    return selectedAmount?.credits || 0
  }

  // 支付视图
  if (viewState === 'payment') {
    return (
      <div className="space-y-6">
        <div className="flex items-center gap-3">
          <Button
            variant="ghost"
            size="sm"
            onClick={handlePaymentCancel}
            className="p-2"
          >
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div>
            <h2 className="text-xl font-bold">{t("confirmPayment")}</h2>
            <p className="text-sm text-muted-foreground">
              {t("selectPaymentMethod")}
            </p>
          </div>
        </div>

        <StripePayment
          packageId={selectedPackage}
          customAmount={selectedPackage === "custom" ? parseFloat(customAmount) : undefined}
          promotionId={availablePromotion?.id}
          onSuccess={handlePaymentSuccess}
          onCancel={handlePaymentCancel}
        />
      </div>
    )
  }

  // 金额选择视图
  return (
    <div className="space-y-6">
      <div className="text-center space-y-2">
        <h2 className="text-2xl font-bold">{t("title")}</h2>
        <p className="text-muted-foreground text-sm">
          {t("subtitle")}
        </p>
      </div>

      {/* 显示选中的金额 */}
      <div className="text-center space-y-3">
        {checkingPromotion ? (
          <div className="space-y-3">
            <div className="text-5xl font-bold text-muted-foreground">
              {getDisplayAmount()}
            </div>
            <div className="flex items-center justify-center gap-2 text-blue-600">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span className="text-sm">{t("calculatingDiscount")}</span>
            </div>
          </div>
        ) : availablePromotion ? (
          <div className="space-y-2">
            <div className="text-3xl font-bold text-muted-foreground line-through">
              {getDisplayAmount()}
            </div>
            <div className="text-5xl font-bold text-green-600">
              ${availablePromotion.finalAmount.toFixed(2)}
            </div>
            <div className="flex items-center justify-center gap-2">
              <Badge variant="default" className="bg-green-600">
                <Tag className="w-3 h-3 mr-1" />
                {availablePromotion.display_name}
              </Badge>
              <span className="text-sm text-green-600 font-medium">
                {t("save", { amount: availablePromotion.discountAmount.toFixed(2) })}
              </span>
            </div>
          </div>
        ) : (
          <div className="text-5xl font-bold">
            {getDisplayAmount()}
          </div>
        )}
      </div>

      {/* 优惠信息提示 */}
      {availablePromotion && (
        <Alert className="bg-green-50 border-green-200">
          <Tag className="h-4 w-4 text-green-600" />
          <AlertDescription className="text-green-800">
            <strong>{availablePromotion.display_name}</strong>
            {availablePromotion.description && (
              <div className="text-sm mt-1">{availablePromotion.description}</div>
            )}
          </AlertDescription>
        </Alert>
      )}

      {/* 金额选择按钮 */}
      <div className="flex flex-wrap justify-center gap-3">
        {CREDIT_PACKAGES.map((pkg) => (
          <Button
            key={pkg.id}
            variant={selectedPackage === pkg.id ? "default" : "outline"}
            onClick={() => setSelectedPackage(pkg.id)}
            className="min-w-[100px]"
            disabled={loading || checkingPromotion}
          >
            {pkg.name}
          </Button>
        ))}
        <Button
          variant={selectedPackage === "custom" ? "default" : "outline"}
          onClick={() => setSelectedPackage("custom")}
          className="min-w-[100px]"
          disabled={loading || checkingPromotion}
        >
          {t("custom")}
        </Button>
      </div>

      {/* 自定义金额输入框 */}
      {selectedPackage === "custom" && (
        <div className="flex justify-center">
          <div className="w-64 space-y-2">
            <Input
              type="number"
              placeholder={t("customAmountPlaceholder")}
              value={customAmount}
              onChange={(e) => setCustomAmount(e.target.value)}
              min="10"
              max="10000"
              step="1"
              className="text-center"
              disabled={loading || checkingPromotion}
            />
            <p className="text-xs text-muted-foreground text-center">
              {t("customAmountHint")}
            </p>
          </div>
        </div>
      )}

      {/* 充值按钮 */}
      <div className="flex justify-center pt-4">
        <Button
          size="lg"
          onClick={handlePurchase}
          disabled={loading || checkingPromotion || (selectedPackage === "custom" && (!customAmount || parseFloat(customAmount) < 10))}
          className="min-w-[200px]"
        >
          {loading ? t("processing") : checkingPromotion ? t("calculatingPromotion") : t("continuePayment")}
        </Button>
      </div>

      {/* <div className="text-center text-xs text-muted-foreground pt-4">
        <p>由 Stripe 提供安全支付服务</p>
      </div> */}
    </div>
  )
}
