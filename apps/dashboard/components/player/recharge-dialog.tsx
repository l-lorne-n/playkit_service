"use client"

import * as React from "react"
import { useTranslations } from "next-intl"
import {
  Button,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  Input,
  Label,
} from "@playkit/ui"
import { StripePaymentUnified } from "@/components/player/stripe-payment-unified"
import { useRegion } from "@/hooks/use-region"

const PRESET_AMOUNTS = [5, 10, 25, 50]

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  defaultAmount?: number
  onSuccess?: () => void
}

/**
 * Shared embedded Stripe recharge dialog.
 * Used by both the player welcome page and the developer wallet page.
 */
export function RechargeDialog({
  open,
  onOpenChange,
  defaultAmount = 10,
  onSuccess,
}: Props) {
  const t = useTranslations("common.payment")
  const [amount, setAmount] = React.useState<number>(defaultAmount)
  const [custom, setCustom] = React.useState<string>("")
  const { showCnyEstimate, exchangeRate } = useRegion()

  React.useEffect(() => {
    if (open) {
      setAmount(defaultAmount)
      setCustom("")
    }
  }, [open, defaultAmount])

  const effectiveAmount = custom
    ? Math.max(1, Math.min(10000, Number(custom) || 0))
    : amount

  const handleSuccess = () => {
    onSuccess?.()
    onOpenChange(false)
    window.location.reload()
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("rechargeTitle")}</DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-2">
            <Label className="text-sm text-muted-foreground">
              {t("selectAmount")}
            </Label>
            <div className="grid grid-cols-4 gap-2">
              {PRESET_AMOUNTS.map((amt) => (
                <Button
                  key={amt}
                  variant={
                    !custom && amount === amt ? "default" : "outline"
                  }
                  size="sm"
                  onClick={() => {
                    setAmount(amt)
                    setCustom("")
                  }}
                >
                  ${amt}
                </Button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="custom-amount" className="text-sm text-muted-foreground">
              {t("customAmount")}
            </Label>
            <Input
              id="custom-amount"
              type="number"
              step="0.01"
              min="1"
              max="10000"
              value={custom}
              onChange={(e) => setCustom(e.target.value)}
              placeholder="$"
              className="text-base"
            />
          </div>

          {effectiveAmount >= 1 && (
            <StripePaymentUnified
              key={effectiveAmount}
              packageId="custom"
              customAmount={effectiveAmount}
              showCnyEstimate={showCnyEstimate}
              exchangeRate={exchangeRate ?? undefined}
              onSuccess={handleSuccess}
              onCancel={() => onOpenChange(false)}
            />
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
