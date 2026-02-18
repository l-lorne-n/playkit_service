"use client"

import { useState, useEffect, useCallback } from "react"
import { useRouter, useSearchParams, usePathname } from "next/navigation"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@playkit/ui"
import { Button } from "@playkit/ui"
import { RadioGroup, RadioGroupItem } from "@playkit/ui"
import { Label } from "@playkit/ui"
import { Badge } from "@playkit/ui"
import { Alert, AlertDescription } from "@playkit/ui"
import { toast } from "sonner"
import { useTranslations } from "next-intl"
import { CreditCard, Coins, AlertTriangle, Loader2, Wallet, Gamepad2 } from "lucide-react"
import { StatusInfoCard } from "@playkit/ui"
import { WalletBalanceAlert } from "@/components/wallet-balance-alert"

// All possible channel types
type AllDistributionChannel = 'standalone' | 'steam_release' | 'steam_demo' | 'steam_playtest' | 'ios' | 'android' | 'xbox' | 'playstation' | 'nintendo' | 'epic'

interface Game {
  id: string
  name: string
  billing_to?: 'player' | 'developer'
  is_suspended: boolean
  is_hosted: boolean
  channel_type?: AllDistributionChannel
}

interface GameBillingSectionProps {
  game: Game
}

export function GameBillingSection({ game }: GameBillingSectionProps) {
  const t = useTranslations("dashboard.billing")
  const searchParams = useSearchParams()
  const pathname = usePathname()
  const isStandalone = !game.channel_type || game.channel_type === 'standalone'
  const isSteamChannel = game.channel_type?.startsWith('steam_') ?? false

  // Navigate to bonus section
  const navigateToBonus = useCallback(() => {
    window.history.pushState(null, '', `${pathname}?view=bonus`)
    // Dispatch a popstate event to trigger the dashboard to update
    window.dispatchEvent(new PopStateEvent('popstate'))
    // Scroll to bonus section
    setTimeout(() => {
      const element = document.getElementById('section-bonus')
      element?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }, 100)
  }, [pathname])

  // All channels now support on_demand (player) mode
  // The difference is the wallet source: standalone → unified_wallet, others → channel_wallet
  const [billingTo, setBillingTo] = useState<'player' | 'developer'>(game.billing_to || 'player')
  const [saving, setSaving] = useState(false)

  // Sync billingTo state when game prop changes
  useEffect(() => {
    setBillingTo(game.billing_to || 'player')
  }, [game.billing_to])

  const isGameModifiable = !game.is_suspended && !game.is_hosted
  // Currently only 'player' (on_demand) mode is fully implemented
  // 'developer' (pay_by_game_currency) mode is Coming Soon
  const canChangeBillingMode = isGameModifiable

  const handleSave = async () => {
    if (billingTo === game.billing_to) {
      return
    }

    setSaving(true)
    try {
      const response = await fetch(`/api/games/${game.id}/settings`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ billing_to: billingTo })
      })

      if (!response.ok) {
        const data = await response.json()
        throw new Error(data.error || 'Failed to update')
      }

      toast.success(t("updateSuccess"))
      // Reload page to refresh game data
      setTimeout(() => window.location.reload(), 500)
    } catch (error: any) {
      toast.error(error.message || t("updateFailed"))
    } finally {
      setSaving(false)
    }
  }

  const hasChanges = billingTo !== (game.billing_to || 'player')

  return (
    <div className="space-y-6">
      {/* Payment Channel Card */}
      <Card>
        <CardHeader className="pb-3 lg:pb-4">
          <CardTitle className="text-base lg:text-lg">{t("paymentChannel")}</CardTitle>
          <CardDescription className="text-sm lg:text-base">{t("paymentChannelDesc")}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {/* PlayKit Recharge */}
          <StatusInfoCard
            icon={Wallet}
            title={t("playkitRecharge")}
            description={t("playkitRechargeDesc")}
            enabled={isStandalone}
            badge={!isStandalone ? t("standaloneOnly") : undefined}
          />

          {/* Steam IAP */}
          <StatusInfoCard
            icon={Gamepad2}
            title={t("steamIAP")}
            description={t("steamIAPDesc")}
            enabled={!isStandalone}
            badge={isStandalone ? t("steamChannelOnly") : undefined}
          />
        </CardContent>
      </Card>

      {/* Billing Mode Card */}
      <Card>
        <CardHeader className="pb-3 lg:pb-4">
          <CardTitle className="text-base lg:text-lg">{t("title")}</CardTitle>
          <CardDescription className="text-sm lg:text-base">{t("description")}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {/* Wallet source info for non-standalone channels */}
          {!isStandalone && (
            <Alert>
              <Wallet className="h-4 w-4" />
              <AlertDescription>
                {t("channelWalletNotice")}
              </AlertDescription>
            </Alert>
          )}

          <RadioGroup
            value={billingTo}
            onValueChange={(v) => setBillingTo(v as 'player' | 'developer')}
            disabled={!canChangeBillingMode}
          >
            {/* Pay-per-use Mode (on_demand) - Available for all channels */}
            <div className={`flex items-start space-x-3 p-4 border rounded-lg transition-colors ${
              billingTo === 'player' ? 'border-primary bg-primary/5' : 'border-border'
            }`}>
              <RadioGroupItem value="player" id="player" disabled={!canChangeBillingMode} />
              <Label htmlFor="player" className={`flex-1 ${canChangeBillingMode ? 'cursor-pointer' : 'cursor-not-allowed'}`}>
                <div className="flex items-center gap-2 font-medium">
                  <CreditCard className="h-4 w-4" />
                  {t("payPerUseMode")}
                  <Badge variant="default" className="text-xs">{t("recommended")}</Badge>
                </div>
                <p className="text-sm text-muted-foreground mt-1">
                  {isStandalone ? t("payPerUseModeDesc") : t("payPerUseModeDescChannel")}
                </p>
                {!isStandalone && (
                  <p className="text-xs text-muted-foreground mt-2">
                    {t("channelWalletDesc")}
                  </p>
                )}
              </Label>
            </div>

            {/* Pay-by-game-currency Mode - Coming Soon */}
            <div className="flex items-start space-x-3 p-4 border rounded-lg transition-colors border-border opacity-50">
              <RadioGroupItem value="developer" id="developer" disabled={true} />
              <Label htmlFor="developer" className="flex-1 cursor-not-allowed">
                <div className="flex items-center gap-2 font-medium">
                  <Coins className="h-4 w-4" />
                  {t("iapMode")}
                  <Badge variant="outline" className="text-xs">{t("comingSoon")}</Badge>
                </div>
                <p className="text-sm text-muted-foreground mt-1">
                  {t("iapModeDesc")}
                </p>
                <p className="text-xs text-muted-foreground mt-2 italic">
                  {t("iapModeNote")}
                </p>
              </Label>
            </div>
          </RadioGroup>

          {billingTo === 'developer' && (
            <WalletBalanceAlert />
          )}

          {!isGameModifiable && (
            <Alert>
              <AlertTriangle className="h-4 w-4" />
              <AlertDescription>
                {game.is_suspended ? t("gameSuspended") : t("gameHosted")}
              </AlertDescription>
            </Alert>
          )}

          <Button
            onClick={handleSave}
            disabled={saving || !hasChanges || !isGameModifiable}
          >
            {saving ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                {t("saving")}
              </>
            ) : (
              t("save")
            )}
          </Button>
        </CardContent>
      </Card>

      {/* Link to Bonus Section */}
      <p className="text-sm text-muted-foreground">
        {t("bonusHint")}{" "}
        <button
          onClick={navigateToBonus}
          className="text-primary hover:underline cursor-pointer"
        >
          {t("giftsAndDiscounts")}
        </button>
      </p>
    </div>
  )
}
