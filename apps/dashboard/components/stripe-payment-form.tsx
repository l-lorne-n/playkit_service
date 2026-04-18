"use client"

import { useState, useEffect, useRef } from "react"
import {
  PaymentElement,
  useStripe,
  useElements,
  Elements,
} from "@stripe/react-stripe-js"
import { loadStripe, type Stripe, type StripeElementsOptions } from "@stripe/stripe-js"
import { Button } from "@playkit/ui"
import { Alert, AlertDescription } from "@playkit/ui"
import { Loader2, CheckCircle, AlertCircle } from "lucide-react"
import { useTranslations, useLocale } from "next-intl"
import * as Sentry from "@sentry/nextjs"

// 延迟初始化 Stripe - 只在客户端加载
let stripePromise: Promise<Stripe | null> | null = null
const getStripe = () => {
  if (!stripePromise && typeof window !== 'undefined') {
    stripePromise = loadStripe(process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY!)
  }
  return stripePromise
}

interface PaymentFormProps {
  clientSecret: string
  amount: number
  credits: number
  onSuccess: () => void
  onCancel: () => void
}

function PaymentFormContent({ amount, credits, onSuccess, onCancel }: Omit<PaymentFormProps, 'clientSecret'>) {
  const t = useTranslations("dashboard.account.paymentForm")
  const stripe = useStripe()
  const elements = useElements()
  const [isProcessing, setIsProcessing] = useState(false)
  const [paymentStatus, setPaymentStatus] = useState<'idle' | 'processing' | 'success' | 'error'>('idle')
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  
  // Track mounted state to prevent updates after unmount
  const isMountedRef = useRef(true)
  useEffect(() => {
    isMountedRef.current = true
    return () => {
      isMountedRef.current = false
    }
  }, [])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!stripe || !elements) {
      return
    }

    setIsProcessing(true)
    setPaymentStatus('processing')
    setErrorMessage(null)

    try {
      // 先提交表单以验证
      const { error: submitError } = await elements.submit()
      if (!isMountedRef.current) return
      if (submitError) {
        setErrorMessage(submitError.message || t("formValidationFailed"))
        setPaymentStatus('error')
        setIsProcessing(false)
        return
      }

      const { error, paymentIntent } = await stripe.confirmPayment({
        elements,
        confirmParams: {
          // 对于需要重定向的支付方式（支付宝、微信），跳转到成功页面
          return_url: `${window.location.origin}/payment/success`,
        },
        redirect: "if_required",
      })

      if (!isMountedRef.current) return

      if (error) {
        // 显示错误信息
        setErrorMessage(error.message || t("paymentFailed"))
        setPaymentStatus('error')
        setIsProcessing(false)
      } else if (paymentIntent) {
        if (paymentIntent.status === "succeeded") {
          setPaymentStatus('success')
          setTimeout(() => {
            if (isMountedRef.current) onSuccess()
          }, 1500)
        } else if (paymentIntent.status === "processing") {
          // 异步支付方式处理中
          setPaymentStatus('success')
          setErrorMessage(null)
          setTimeout(() => {
            if (isMountedRef.current) onSuccess()
          }, 1500)
        } else if (paymentIntent.status === "requires_action") {
          // 需要额外操作（如3D安全验证），Stripe会自动处理
          setIsProcessing(false)
        } else {
          setIsProcessing(false)
        }
      }
    } catch (err) {
      // Handle Stripe Element unmount error gracefully
      if (!isMountedRef.current) {
        // Component unmounted during payment - log to Sentry but don't show error
        Sentry.captureException(err, {
          tags: { component: 'stripe-payment-form', error_type: 'element_unmounted' },
          extra: { message: 'Payment form unmounted during payment processing' }
        })
        return
      }

      // Other unexpected errors
      Sentry.captureException(err, {
        tags: { component: 'stripe-payment-form', error_type: 'payment_error' }
      })
      setErrorMessage(t("paymentFailed"))
      setPaymentStatus('error')
      setIsProcessing(false)
    }
  }

  if (paymentStatus === 'success') {
    return (
      <div className="text-center py-8 space-y-4">
        <CheckCircle className="w-16 h-16 text-green-500 mx-auto" />
        <h3 className="text-xl font-semibold text-green-600">{t("paymentSuccess")}</h3>
        <p className="text-muted-foreground">
          {t("paymentSuccessDesc", { amount: amount.toFixed(2), credits: credits.toFixed(2) })}
        </p>
      </div>
    )
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div className="bg-muted/50 rounded-lg p-4 mb-4">
        <div className="flex justify-between items-center">
          <span className="text-gray-600">{t("paymentAmount")}</span>
          <span className="text-2xl font-bold">¥{amount.toFixed(2)}</span>
        </div>
        <div className="flex justify-between items-center mt-2 text-sm">
          <span className="text-gray-500">{t("creditsReceived")}</span>
          <span className="text-green-600 font-medium">¥{credits.toFixed(2)}</span>
        </div>
      </div>

      <PaymentElement
        options={{
          layout: "tabs",
          paymentMethodOrder: ["alipay", "wechat_pay", "card"],
        }}
      />

      {errorMessage && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>{errorMessage}</AlertDescription>
        </Alert>
      )}

      <div className="flex gap-3">
        <Button
          type="button"
          variant="outline"
          onClick={onCancel}
          disabled={isProcessing}
          className="flex-1"
        >
          {t("cancel")}
        </Button>
        <Button
          type="submit"
          disabled={!stripe || !elements || isProcessing}
          className="flex-1"
        >
          {isProcessing ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              {t("processing")}
            </>
          ) : (
            `${t("pay")} ¥${amount.toFixed(2)}`
          )}
        </Button>
      </div>

      <p className="text-xs text-center text-muted-foreground">
        {t("securedByStripe")}
      </p>
    </form>
  )
}

export function StripePaymentForm({ clientSecret, amount, credits, onSuccess, onCancel }: PaymentFormProps) {
  const locale = useLocale()
  // 将 next-intl locale 映射到 Stripe locale
  const stripeLocale = locale === 'zh-CN' ? 'zh' : 'en'

  const options: StripeElementsOptions = {
    clientSecret,
    appearance: {
      theme: "stripe",
      variables: {
        colorPrimary: "#2563eb",
        colorBackground: "#ffffff",
        colorText: "#1f2937",
        colorDanger: "#dc2626",
        fontFamily: "system-ui, sans-serif",
        borderRadius: "8px",
      },
    },
    locale: stripeLocale,
  }

  return (
    <Elements stripe={getStripe()} options={options}>
      <PaymentFormContent
        amount={amount}
        credits={credits}
        onSuccess={onSuccess}
        onCancel={onCancel}
      />
    </Elements>
  )
}

interface StripePaymentProps {
  packageId: string
  customAmount?: number
  promotionId?: string
  onSuccess: () => void
  onCancel: () => void
}

export function StripePayment({ packageId, customAmount, promotionId, onSuccess, onCancel }: StripePaymentProps) {
  const t = useTranslations("dashboard.account.paymentForm")
  const [clientSecret, setClientSecret] = useState<string | null>(null)
  const [paymentInfo, setPaymentInfo] = useState<{ amount: number; credits: number } | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const createPaymentIntent = async () => {
      try {
        setLoading(true)
        setError(null)

        const response = await fetch("/api/stripe/create-payment-intent", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            packageId,
            customAmount,
            promotionId,
          }),
        })

        if (!response.ok) {
          const data = await response.json()
          throw new Error(data.error || t("createPaymentFailed"))
        }

        const data = await response.json()
        setClientSecret(data.clientSecret)
        setPaymentInfo({
          amount: data.amount,
          credits: data.credits,
        })
      } catch (err) {
        setError(err instanceof Error ? err.message : t("createPaymentFailedRetry"))
      } finally {
        setLoading(false)
      }
    }

    createPaymentIntent()
  }, [packageId, customAmount, promotionId, t])

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-12 space-y-4">
        <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
        <p className="text-muted-foreground">{t("preparingPayment")}</p>
      </div>
    )
  }

  if (error) {
    return (
      <div className="space-y-4">
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
        <div className="flex gap-3">
          <Button variant="outline" onClick={onCancel} className="flex-1">
            {t("back")}
          </Button>
          <Button onClick={() => window.location.reload()} className="flex-1">
            {t("retry")}
          </Button>
        </div>
      </div>
    )
  }

  if (!clientSecret || !paymentInfo) {
    return null
  }

  return (
    <StripePaymentForm
      clientSecret={clientSecret}
      amount={paymentInfo.amount}
      credits={paymentInfo.credits}
      onSuccess={onSuccess}
      onCancel={onCancel}
    />
  )
}
