"use client"

import { useState, useEffect } from "react"
import { Alert, AlertDescription } from "@playkit/ui/alert"
import { AlertTriangle, Loader2 } from "lucide-react"
import { useTranslations } from "next-intl"
import { useRegion } from "@/hooks/use-region"

const LOW_BALANCE_THRESHOLD_USD = 10

interface WalletBalanceAlertProps {
  className?: string
}

export function WalletBalanceAlert({ className }: WalletBalanceAlertProps) {
  const t = useTranslations("dashboard.billing")
  const [walletBalance, setWalletBalance] = useState<number | null>(null)
  const [loading, setLoading] = useState(true)

  const { showCnyEstimate, exchangeRate } = useRegion()

  const formatBalance = (usdAmount: number): string => {
    const usdStr = `$${usdAmount.toFixed(2)}`
    if (showCnyEstimate && exchangeRate) {
      const cnyAmount = usdAmount * exchangeRate
      return `${usdStr} (约¥${cnyAmount.toFixed(2)})`
    }
    return usdStr
  }

  useEffect(() => {
    setLoading(true)
    fetch('/api/wallet')
      .then(res => res.json())
      .then(data => {
        const balance = data.wallet?.balance_usd
        setWalletBalance(typeof balance === 'number' ? balance : parseFloat(balance) || 0)
      })
      .catch(err => {
        console.error('Failed to fetch wallet balance:', err)
        setWalletBalance(0)
      })
      .finally(() => setLoading(false))
  }, [])

  const isLowBalance = walletBalance !== null && walletBalance < LOW_BALANCE_THRESHOLD_USD

  return (
    <Alert variant={isLowBalance ? "destructive" : "default"} className={className}>
      <AlertTriangle className="h-4 w-4" />
      <AlertDescription>
        {loading ? (
          <span className="flex items-center gap-2">
            <Loader2 className="h-4 w-4 animate-spin" />
            {t("loadingBalance")}
          </span>
        ) : (
          <>
            {t("currentBalance")}: {formatBalance(walletBalance ?? 0)}
            {isLowBalance && ` - ${t("lowBalanceWarning")}`}
          </>
        )}
      </AlertDescription>
    </Alert>
  )
}
