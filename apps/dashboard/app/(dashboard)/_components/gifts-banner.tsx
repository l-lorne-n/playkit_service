"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { useTranslations } from "next-intl"
import { toast } from "sonner"
import { CheckCircle2, Gift, Loader2 } from "lucide-react"
import {
  Button,
  Card,
  CardContent,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@playkit/ui"
import { Confetti, type ConfettiRef } from "@/components/ui/confetti"
import { formatTransactionAmount } from "@/lib/currency-display"
import type { AvailableGift } from "../wallet/_types"
import { redeemDeveloperGiftAction } from "../wallet/_actions"

export function GiftsBanner({ gifts }: { gifts: AvailableGift[] }) {
  const t = useTranslations("dashboard.overview.gifts")
  const router = useRouter()
  const [open, setOpen] = React.useState(false)
  const [dismissed, setDismissed] = React.useState(false)
  const [claiming, setClaiming] = React.useState<string | null>(null)
  // 领取成功后展示的礼包名；非 null 即打开成功弹窗。
  const [successName, setSuccessName] = React.useState<string | null>(null)
  const confettiRef = React.useRef<ConfettiRef>(null)

  if ((gifts.length === 0 || dismissed) && successName === null) return null

  const claim = (gift: AvailableGift) => {
    if (claiming) return
    setClaiming(gift.name)
    void redeemDeveloperGiftAction({ giftName: gift.name })
      .then((result) => {
        if (result.ok) {
          setOpen(false)
          setSuccessName(gift.displayName)
          confettiRef.current?.fire({})
          router.refresh()
        } else {
          toast.error(t("claimFailed"), { description: result.message })
        }
      })
      .finally(() => setClaiming(null))
  }

  const lead = gifts[0]
  // 横幅本体仅在有可领取礼包且未关闭时显示；成功弹窗独立渲染，
  // 这样领取后即使礼包列表（refresh 后）清空，成功提示仍会保留。
  const showBanner = gifts.length > 0 && !dismissed

  return (
    <>
      {showBanner && lead ? (
      <React.Fragment>
      <div className="relative">
        <Card className="border-amber-200 bg-gradient-to-r from-amber-50 to-orange-50 dark:border-amber-900/40 dark:from-amber-950/30 dark:to-orange-950/20">
          <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
            <div className="flex min-w-0 items-center gap-3">
              <div className="rounded-lg bg-amber-100 p-2 dark:bg-amber-900/40">
                <Gift className="h-5 w-5 text-amber-600 dark:text-amber-400" />
              </div>
              <div className="min-w-0">
                <h3 className="font-medium text-amber-900 dark:text-amber-200">
                  {t("bannerTitle", { count: gifts.length })}
                </h3>
                <p className="truncate text-sm text-amber-700 dark:text-amber-300/80">
                  {lead.displayName}
                  {lead.description ? ` · ${lead.description}` : ""}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                onClick={() => setOpen(true)}
                className="bg-amber-600 text-white hover:bg-amber-700"
              >
                <Gift className="mr-1 h-4 w-4" />
                {t("claimNow")}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setDismissed(true)}
                className="text-amber-700 hover:text-amber-800 dark:text-amber-300"
              >
                {t("claimLater")}
              </Button>
            </div>
          </CardContent>
        </Card>
        <Confetti
          ref={confettiRef}
          className="pointer-events-none absolute left-0 top-0 z-50 size-full"
        />
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Gift className="h-5 w-5 text-amber-600" />
              {t("dialogTitle")}
            </DialogTitle>
            <DialogDescription>{t("dialogDesc")}</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            {gifts.map((gift) => (
              <div key={gift.id} className="space-y-3 rounded-lg border p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-medium">{gift.displayName}</div>
                    {gift.description ? (
                      <div className="text-sm text-muted-foreground">
                        {gift.description}
                      </div>
                    ) : null}
                  </div>
                  {gift.kind === "balance" || gift.kind === "credits" ? (
                    <div className="shrink-0 text-lg font-semibold tabular-nums text-green-600">
                      {formatTransactionAmount(gift.amount)}
                    </div>
                  ) : null}
                </div>
                <Button
                  onClick={() => claim(gift)}
                  disabled={claiming !== null}
                  className="w-full bg-amber-600 text-white hover:bg-amber-700"
                >
                  {claiming === gift.name ? (
                    <Loader2 className="mr-1 h-4 w-4 animate-spin" />
                  ) : (
                    <Gift className="mr-1 h-4 w-4" />
                  )}
                  {t("claimNow")}
                </Button>
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>
      </React.Fragment>
      ) : null}

      {/* 领取成功后的结果弹窗（非静默） */}
      <Dialog
        open={successName !== null}
        onOpenChange={(o) => !o && setSuccessName(null)}
      >
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5 text-green-600" />
              {t("claimSuccess")}
            </DialogTitle>
            <DialogDescription>
              {t("claimSuccessDesc", { name: successName ?? "" })}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button onClick={() => setSuccessName(null)}>{t("done")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
