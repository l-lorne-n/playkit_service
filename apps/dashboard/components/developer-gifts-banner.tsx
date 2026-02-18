"use client"

import { useEffect, useState, useRef } from "react"
import { Card, CardContent } from "@playkit/ui/card"
import { Button } from "@playkit/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@playkit/ui/dialog"
import {
  Gift,
  RefreshCw,
} from "lucide-react"
import { toast } from "sonner"
import { Confetti, type ConfettiRef } from "@playkit/ui/confetti"
import { useTranslations, useLocale } from "next-intl"
import { getLocalizedText } from "@/lib/i18n-utils"

interface DeveloperGift {
  id: string
  name: string
  display_name: string
  description: string | null
  gift_type: 'balance' | 'credits' | 'features'
  amount: number
}

export function DeveloperGiftsBanner() {
  const [availableGifts, setAvailableGifts] = useState<DeveloperGift[]>([])
  const [showGiftDialog, setShowGiftDialog] = useState(false)
  const [claimingGift, setClaimingGift] = useState(false)
  const [dismissed, setDismissed] = useState(false)
  const confettiRef = useRef<ConfettiRef>(null)
  const t = useTranslations("dashboard.gifts")
  const locale = useLocale()

  useEffect(() => {
    fetchGifts()
  }, [])

  const fetchGifts = async () => {
    try {
      const response = await fetch("/api/developer/gifts")
      if (response.ok) {
        const data = await response.json()
        setAvailableGifts(data.availableGifts || [])
      }
    } catch (error) {
      console.error("Failed to fetch gifts:", error)
    }
  }

  const handleClaimGift = async (giftName: string) => {
    setClaimingGift(true)
    try {
      const response = await fetch("/api/developer/gifts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ giftName }),
      })

      const data = await response.json()
      
      if (data.success) {
        const localizedGiftName = getLocalizedText(data.giftName, locale)
        toast.success(t("claimSuccess"), {
          description: t("claimSuccessMessage", { giftName: localizedGiftName })
        })
        // 触发confetti动画
        confettiRef.current?.fire({})
        // 刷新礼品列表
        await fetchGifts()
        setShowGiftDialog(false)
      } else {
        toast.error(t("claimFailed"), { description: data.message || t("networkError") })
      }
    } catch (error) {
      console.error("Failed to claim gift:", error)
      toast.error(t("claimFailed"), { description: t("networkError") })
    } finally {
      setClaimingGift(false)
    }
  }

  // 如果没有礼品或已被关闭，不显示
  if (availableGifts.length === 0 || dismissed) {
    return null
  }

  return (
    <>
      {/* 礼品横幅 */}
      <div className="relative">
        <Card className="border-amber-200 bg-gradient-to-r from-amber-50 to-orange-50">
        <CardContent className="p-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-3">
              <div className="p-2 bg-amber-100 rounded-lg">
                <Gift className="w-5 h-5 text-amber-600" />
              </div>
              <div>
                <h3 className="font-medium text-amber-900">
                  {t("bannerTitle", { count: availableGifts.length })}
                </h3>
                <p className="text-sm text-amber-700">
                  {getLocalizedText(availableGifts[0]?.display_name, locale)} - {getLocalizedText(availableGifts[0]?.description, locale)}
                </p>
              </div>
            </div>
            <div className="flex items-center space-x-2">
              <Button
                onClick={() => setShowGiftDialog(true)}
                className="bg-amber-600 hover:bg-amber-700 text-white"
                size="sm"
              >
                <Gift className="w-4 h-4 mr-2" />
                {t("claimNow")}
              </Button>
              <Button
                onClick={() => setDismissed(true)}
                variant="ghost"
                size="sm"
                className="text-amber-600 hover:text-amber-700"
              >
                {t("claimLater")}
              </Button>
            </div>
          </div>
        </CardContent>
        </Card>

        {/* Confetti overlay */}
        <Confetti
          ref={confettiRef}
          className="absolute top-0 left-0 z-50 size-full pointer-events-none"
        />
      </div>

      {/* 礼品领取对话框 */}
      <Dialog open={showGiftDialog} onOpenChange={setShowGiftDialog}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center space-x-2">
              <Gift className="w-5 h-5 text-amber-600" />
              <span>{t("claimDialogTitle")}</span>
            </DialogTitle>
            <DialogDescription>
              {t("claimDialogDescription")}
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-4">
            {availableGifts.map((gift) => (
              <div key={gift.id} className="border rounded-lg p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="font-medium text-gray-900">{getLocalizedText(gift.display_name, locale)}</h4>
                    <p className="text-sm text-gray-600">{getLocalizedText(gift.description, locale)}</p>
                  </div>
                  <div className="text-right">
                    {gift.gift_type === 'balance' && (
                      <div className="text-lg font-bold text-green-600">
                        ¥{Number(gift.amount).toFixed(2)}
                      </div>
                    )}
                  </div>
                </div>

                <Button
                  onClick={() => handleClaimGift(gift.name)}
                  disabled={claimingGift}
                  className="w-full bg-amber-600 hover:bg-amber-700 text-white"
                >
                  {claimingGift ? (
                    <RefreshCw className="w-4 h-4 mr-2 animate-spin" />
                  ) : (
                    <Gift className="w-4 h-4 mr-2" />
                  )}
                  {claimingGift ? t("claiming") : t("claimNow")}
                </Button>
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}