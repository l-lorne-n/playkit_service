"use client"

/**
 * 统一钱包 Stripe Elements 支付组件
 *
 * 使用 PaymentIntent + Stripe Elements 嵌入式支付
 * 支持信用卡、支付宝、微信支付（中国用户）
 */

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
import * as Sentry from "@sentry/nextjs"
import { useLocale } from "next-intl"

// 延迟初始化 Stripe - 只在客户端加载
let stripePromise: Promise<Stripe | null> | null = null
const getStripe = () => {
  if (!stripePromise && typeof window !== 'undefined') {
    stripePromise = loadStripe(process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY!)
  }
  return stripePromise
}

interface PaymentFormContentProps {
  amountUsd: number
  showCnyEstimate?: boolean
  exchangeRate?: number
  onSuccess: () => void
  onCancel: () => void
}

function PaymentFormContent({
  amountUsd,
  showCnyEstimate,
  exchangeRate,
  onSuccess,
  onCancel
}: PaymentFormContentProps) {
  const stripe = useStripe()
  const elements = useElements()
  const [isProcessing, setIsProcessing] = useState(false)
  const [paymentStatus, setPaymentStatus] = useState<'idle' | 'processing' | 'success' | 'error'>('idle')
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [elementReady, setElementReady] = useState(false)
  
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
        setErrorMessage(submitError.message || "表单验证失败")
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
        setErrorMessage(error.message || "支付失败")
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
          tags: { component: 'stripe-payment-unified', error_type: 'element_unmounted' },
          extra: { message: 'Payment form unmounted during payment processing' }
        })
        return
      }

      // Other unexpected errors
      Sentry.captureException(err, {
        tags: { component: 'stripe-payment-unified', error_type: 'payment_error' }
      })
      setErrorMessage("支付失败")
      setPaymentStatus('error')
      setIsProcessing(false)
    }
  }

  if (paymentStatus === 'success') {
    return (
      <div className="text-center py-8 space-y-4">
        <CheckCircle className="w-16 h-16 text-green-500 mx-auto" />
        <h3 className="text-xl font-semibold text-green-600">支付成功</h3>
        <p className="text-muted-foreground">
          已成功充值 ${amountUsd.toFixed(2)} 到您的账户
        </p>
      </div>
    )
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div className="bg-muted/50 rounded-lg p-4 mb-4">
        <div className="flex justify-between items-center">
          <span className="text-muted-foreground">支付金额</span>
          <div className="text-right">
            <span className="text-2xl font-bold">${amountUsd.toFixed(2)}</span>
            {showCnyEstimate && exchangeRate && (
              <p className="text-sm text-muted-foreground">
                约¥{(amountUsd * exchangeRate).toFixed(2)}
              </p>
            )}
          </div>
        </div>
        <div className="flex justify-between items-center mt-2 text-sm">
          <span className="text-muted-foreground">到账余额</span>
          <span className="text-green-600 font-medium">+${amountUsd.toFixed(2)}</span>
        </div>
      </div>

      <PaymentElement
        options={{
          layout: "tabs",
          paymentMethodOrder: showCnyEstimate
            ? ["alipay", "wechat_pay", "card"]
            : ["card"],
        }}
        onReady={() => setElementReady(true)}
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
          返回
        </Button>
        <Button
          type="submit"
          disabled={!stripe || !elements || isProcessing || !elementReady}
          className="flex-1"
        >
          {isProcessing ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              处理中...
            </>
          ) : (
            `支付 $${amountUsd.toFixed(2)}`
          )}
        </Button>
      </div>

      <p className="text-xs text-center text-muted-foreground">
        由 Stripe 安全处理支付
      </p>
    </form>
  )
}

interface StripePaymentFormProps {
  clientSecret: string
  amountUsd: number
  showCnyEstimate?: boolean
  exchangeRate?: number
  onSuccess: () => void
  onCancel: () => void
}

function StripePaymentFormWrapper({
  clientSecret,
  amountUsd,
  showCnyEstimate,
  exchangeRate,
  onSuccess,
  onCancel
}: StripePaymentFormProps) {
  const locale = useLocale()
  // Map next-intl locale to Stripe locale
  const stripeLocale = locale === 'zh-CN' ? 'zh' : locale === 'zh-TW' ? 'zh-TW' : 'en'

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
        amountUsd={amountUsd}
        showCnyEstimate={showCnyEstimate}
        exchangeRate={exchangeRate}
        onSuccess={onSuccess}
        onCancel={onCancel}
      />
    </Elements>
  )
}

interface StripePaymentUnifiedProps {
  packageId: string
  customAmount?: number
  playerToken?: string
  showCnyEstimate?: boolean
  exchangeRate?: number
  onSuccess: () => void
  onCancel: () => void
}

export function StripePaymentUnified({
  packageId,
  customAmount,
  playerToken,
  showCnyEstimate,
  exchangeRate,
  onSuccess,
  onCancel
}: StripePaymentUnifiedProps) {
  const [clientSecret, setClientSecret] = useState<string | null>(null)
  const [paymentInfo, setPaymentInfo] = useState<{ amountUsd: number } | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const createPaymentIntent = async () => {
      try {
        setLoading(true)
        setError(null)

        const headers: HeadersInit = {
          "Content-Type": "application/json",
          ...(playerToken ? { 'Authorization': `Bearer ${playerToken}` } : {})
        }

        const response = await fetch("/api/wallet/create-payment-intent", {
          method: "POST",
          headers,
          body: JSON.stringify({
            packageId,
            customAmount,
            isChinaUser: showCnyEstimate,
          }),
        })

        if (!response.ok) {
          const data = await response.json()
          throw new Error(data.error || "创建支付失败")
        }

        const data = await response.json()
        setClientSecret(data.clientSecret)
        setPaymentInfo({
          amountUsd: data.amountUsd,
        })
      } catch (err) {
        setError(err instanceof Error ? err.message : "创建支付失败，请重试")
      } finally {
        setLoading(false)
      }
    }

    createPaymentIntent()
  }, [packageId, customAmount, playerToken, showCnyEstimate])

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-12 space-y-4">
        <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
        <p className="text-muted-foreground">准备支付...</p>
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
            返回
          </Button>
          <Button onClick={() => window.location.reload()} className="flex-1">
            重试
          </Button>
        </div>
      </div>
    )
  }

  if (!clientSecret || !paymentInfo) {
    return null
  }

  return (
    <StripePaymentFormWrapper
      clientSecret={clientSecret}
      amountUsd={paymentInfo.amountUsd}
      showCnyEstimate={showCnyEstimate}
      exchangeRate={exchangeRate}
      onSuccess={onSuccess}
      onCancel={onCancel}
    />
  )
}
