"use client"

import type React from "react"

import { useState } from "react"
import { CardContent, CardDescription, CardHeader, CardTitle } from "@playkit/ui/card"
import { Button } from "@playkit/ui/button"
import { Input } from "@playkit/ui/input"
import { Label } from "@playkit/ui/label"
import { toast } from "sonner"
import { Gift, Loader2 } from "lucide-react"

interface GiftCodeRedeemProps {
  onRedeemSuccess?: (credits: number) => void
  playerToken?: string
}

export function GiftCodeRedeem({ onRedeemSuccess, playerToken }: GiftCodeRedeemProps) {
  const [giftCode, setGiftCode] = useState("")
  const [isRedeeming, setIsRedeeming] = useState(false)

  const handleRedeem = async () => {
    if (!giftCode.trim()) {
      toast.error("请输入Gift Code", { description: "Gift Code不能为空" })
      return
    }

    setIsRedeeming(true)
    try {
      const headers: HeadersInit = {
        "Content-Type": "application/json",
      }

      // 如果有playerToken，添加Authorization header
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
        toast.success("兑换成功！", { description: `获得了 ${data.credits} 积分` })
        setGiftCode("")
        onRedeemSuccess?.(data.credits)
      } else {
        toast.error("兑换失败", { description: data.error || "请检查Gift Code是否正确" })
      }
    } catch (error) {
      console.error("Failed to redeem gift code:", error)
      toast.error("兑换失败", { description: "网络错误，请稍后重试" })
    } finally {
      setIsRedeeming(false)
    }
  }

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !isRedeeming) {
      handleRedeem()
    }
  }

  return (
    <CardHeader>
      <CardTitle className="flex items-center space-x-2">
        <Gift className="h-5 w-5 text-sky-500" />
        <span>兑换Gift Code</span>
      </CardTitle>
      <CardDescription>输入Gift Code获取额外积分</CardDescription>
      <CardContent className="space-y-4 pt-4">
        <div className="space-y-2">
          <Label htmlFor="gift-code">Gift Code</Label>
          <Input
            id="gift-code"
            type="text"
            placeholder="输入您的Gift Code"
            value={giftCode}
            onChange={(e) => setGiftCode(e.target.value)}
            onKeyPress={handleKeyPress}
            disabled={isRedeeming}
            className="font-mono"
          />
        </div>
        <Button onClick={handleRedeem} disabled={isRedeeming || !giftCode.trim()} className="w-full">
          {isRedeeming ? (
            <>
              <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              兑换中...
            </>
          ) : (
            <>
              <Gift className="h-4 w-4 mr-2" />
              兑换Gift Code
            </>
          )}
        </Button>
      </CardContent>
    </CardHeader>
  )
}
