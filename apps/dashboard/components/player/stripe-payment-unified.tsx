"use client"

/**
 * Unified Wallet Stripe Elements payment component
 *
 * Uses PaymentIntent + Stripe Elements embedded payment
 * Supports credit card, Alipay, WeChat Pay (for China users)
 */

import { useState, useEffect, useRef } from "react"
import {
  PaymentElement,
  useStripe,
  useElements,
  Elements,
} from "@stripe/react-stripe-js"
import { loadStripe, type StripeElementsOptions } from "@stripe/stripe-js"
import { Button } from "@playkit/ui/button"
import { Alert, AlertDescription } from "@playkit/ui/alert"
import { Loader2, CheckCircle, AlertCircle } from "lucide-react"
import { useTranslations } from "next-intl"

// Lazy-init Stripe — only on the client
let stripePromise: Promise<import("@stripe/stripe-js").Stripe | null> | null = null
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
  // PaymentElement（卡号 iframe）异步加载，stripe/elements 会先于它就绪。
  // 在它 onReady 之前禁用支付按钮，避免在表单未准备好时点击。
  const [elementReady, setElementReady] = useState(false)
  const [paymentStatus, setPaymentStatus] = useState<'idle' | 'processing' | 'success' | 'error'>('idle')
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const t = useTranslations("common.payment")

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

    // Submit the form for validation first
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
        return_url: `${window.location.origin}/payment/success`,
      },
      redirect: "if_required",
    })

    if (!isMountedRef.current) return

    if (error) {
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
        setPaymentStatus('success')
        setErrorMessage(null)
        setTimeout(() => {
          if (isMountedRef.current) onSuccess()
        }, 1500)
      } else if (paymentIntent.status === "requires_action") {
        // Stripe handles 3D Secure automatically
        setIsProcessing(false)
      } else {
        setIsProcessing(false)
      }
    }
  }

  if (paymentStatus === 'success') {
    return (
      <div className="text-center py-8 space-y-4">
        <CheckCircle className="w-16 h-16 text-green-500 mx-auto" />
        <h3 className="text-xl font-semibold text-green-600">{t("paymentSuccess")}</h3>
        <p className="text-muted-foreground">
          {t("rechargedDescription", { amount: amountUsd.toFixed(2) })}
        </p>
      </div>
    )
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div className="bg-muted/50 rounded-lg p-4 mb-4">
        <div className="flex justify-between items-center">
          <span className="text-muted-foreground">{t("paymentAmount")}</span>
          <div className="text-right">
            <span className="text-2xl font-bold">${amountUsd.toFixed(2)}</span>
            {showCnyEstimate && exchangeRate && (
              <p className="text-sm text-muted-foreground">
                {t("estimateCny", { cny: `¥${(amountUsd * exchangeRate).toFixed(2)}` })}
              </p>
            )}
          </div>
        </div>
        <div className="flex justify-between items-center mt-2 text-sm">
          <span className="text-muted-foreground">{t("creditsReceived")}</span>
          <span className="text-green-600 font-medium">+${amountUsd.toFixed(2)}</span>
        </div>
      </div>

      <PaymentElement
        onReady={() => setElementReady(true)}
        options={{
          layout: "tabs",
          paymentMethodOrder: showCnyEstimate
            ? ["alipay", "wechat_pay", "card"]
            : ["card"],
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
          {t("back")}
        </Button>
        <Button
          type="submit"
          disabled={!stripe || !elements || !elementReady || isProcessing}
          className="flex-1"
        >
          {isProcessing || !elementReady ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              {isProcessing ? t("processing") : t("preparingPayment")}
            </>
          ) : (
            t("pay", { amount: amountUsd.toFixed(2) })
          )}
        </Button>
      </div>

      <p className="text-xs text-center text-muted-foreground">
        {t("securedByStripe")}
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
    locale: "auto",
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
  const t = useTranslations("common.payment")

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
          throw new Error(data.error || t("createPaymentFailed"))
        }

        const data = await response.json()
        setClientSecret(data.clientSecret)
        setPaymentInfo({
          amountUsd: data.amountUsd,
        })
      } catch (err) {
        setError(err instanceof Error ? err.message : t("createPaymentFailedRetry"))
      } finally {
        setLoading(false)
      }
    }

    createPaymentIntent()
  }, [packageId, customAmount, playerToken, showCnyEstimate, t])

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
