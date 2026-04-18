"use client"

import type React from "react"

import { useState } from "react"
import { useTranslations } from "next-intl"
import { CardContent, CardDescription, CardHeader, CardTitle } from "@playkit/ui"
import { Button } from "@playkit/ui"
import { Input } from "@playkit/ui"
import { Label } from "@playkit/ui"
import { toast } from "sonner"
import { Gift, Loader2 } from "lucide-react"

interface GiftCodeRedeemProps {
  onRedeemSuccess?: (credits: number) => void
  playerToken?: string
}

export function GiftCodeRedeem({ onRedeemSuccess, playerToken }: GiftCodeRedeemProps) {
  const [giftCode, setGiftCode] = useState("")
  const [isRedeeming, setIsRedeeming] = useState(false)
  const t = useTranslations("dashboard.giftCode")

  const handleRedeem = async () => {
    if (!giftCode.trim()) {
      toast.error(t("emptyError"), { description: t("emptyErrorDesc") })
      return
    }

    setIsRedeeming(true)
    try {
      const headers: HeadersInit = {
        "Content-Type": "application/json",
      }

      if (playerToken) {
        headers["Authorization"] = `Bearer ${playerToken}`
      }

      const response = await fetch("/api/player/gift-codes/redeem", {
        method: "POST",
        headers,
        body: JSON.stringify({ code: giftCode.trim() }),
      })

      const data = await response.json()

      if (response.ok) {
        toast.success(t("redeemSuccess"), { description: t("redeemSuccessDesc", { credits: data.credits }) })
        setGiftCode("")
        onRedeemSuccess?.(data.credits)
      } else {
        toast.error(t("redeemFailed"), { description: data.error || t("redeemFailedDesc") })
      }
    } catch (error) {
      console.error("Failed to redeem gift code:", error)
      toast.error(t("redeemFailed"), { description: t("networkError") })
    } finally {
      setIsRedeeming(false)
    }
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !isRedeeming) {
      handleRedeem()
    }
  }

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="gift-code">{t("label")}</Label>
        <Input
          id="gift-code"
          type="text"
          placeholder={t("placeholder")}
          value={giftCode}
          onChange={(e) => setGiftCode(e.target.value)}
          onKeyDown={handleKeyDown}
          disabled={isRedeeming}
          className="font-mono"
        />
      </div>
      <Button onClick={handleRedeem} disabled={isRedeeming || !giftCode.trim()} className="w-full">
        {isRedeeming ? (
          <>
            <Loader2 className="h-4 w-4 mr-2 animate-spin" />
            {t("redeeming")}
          </>
        ) : (
          <>
            <Gift className="h-4 w-4 mr-2" />
            {t("redeem")}
          </>
        )}
      </Button>
    </div>
  )
}
