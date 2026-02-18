"use client"

import { useState, useEffect, useCallback } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@playkit/ui"
import { Button } from "@playkit/ui"
import { Input } from "@playkit/ui"
import { Label } from "@playkit/ui"
import { Alert, AlertDescription } from "@playkit/ui"
import { Skeleton } from "@playkit/ui"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@playkit/ui"
import { Badge } from "@playkit/ui"
import { toast } from "sonner"
import { useTranslations } from "next-intl"
import { Coins, Loader2, Info, ArrowRight, CreditCard, ShoppingCart } from "lucide-react"

// All possible channel types
type AllDistributionChannel = 'standalone' | 'steam_release' | 'steam_demo' | 'steam_playtest' | 'ios' | 'android' | 'xbox' | 'playstation' | 'nintendo' | 'epic'

interface Game {
  id: string
  name: string
  is_suspended: boolean
  is_hosted: boolean
  channel_type?: AllDistributionChannel
  billing_to?: 'player' | 'developer'
  billing_mode?: 'on_demand' | 'iap' | 'free'
}

interface CurrencyConfig {
  id: string
  game_id: string
  usd_to_display_rate: number
  // 赠金配置
  welcome_bonus_enabled: boolean
  welcome_bonus_usd: number
  daily_bonus_enabled: boolean
  daily_bonus_usd: number
  created_at: string
  updated_at: string
}

interface GameCurrencySectionProps {
  game: Game
}

export function GameCurrencySection({ game }: GameCurrencySectionProps) {
  const t = useTranslations("dashboard.currency")

  const [config, setConfig] = useState<CurrencyConfig | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  // Form state - only display rate now (recharge_rate moved to iap_products)
  const [displayRate, setDisplayRate] = useState<string>("100")

  const isGameModifiable = !game.is_suspended && !game.is_hosted
  const isStandalone = !game.channel_type || game.channel_type === 'standalone'

  // Fetch currency config
  const fetchConfig = useCallback(async () => {
    setLoading(true)
    try {
      const response = await fetch(`/api/games/${game.id}/currency`)
      if (response.ok) {
        const data = await response.json()
        if (data.config) {
          setConfig(data.config)
          setDisplayRate(data.config.usd_to_display_rate.toString())
        }
      }
    } catch (error) {
      console.error('Failed to fetch currency config:', error)
      toast.error(t("fetchFailed"))
    } finally {
      setLoading(false)
    }
  }, [game.id, t])

  useEffect(() => {
    fetchConfig()
  }, [fetchConfig])

  const handleSave = async () => {
    const rate = parseFloat(displayRate)

    if (isNaN(rate) || rate <= 0) {
      toast.error(t("invalidDisplayRate"))
      return
    }

    setSaving(true)
    try {
      const response = await fetch(`/api/games/${game.id}/currency`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          usd_to_display_rate: rate
        })
      })

      if (!response.ok) {
        const data = await response.json()
        throw new Error(data.error || 'Failed to update')
      }

      const data = await response.json()
      setConfig(data.config)
      toast.success(t("updateSuccess"))
    } catch (error: any) {
      toast.error(error.message || t("updateFailed"))
    } finally {
      setSaving(false)
    }
  }

  // Calculate preview values
  // For standalone, always use rate of 1
  const effectiveDisplayRate = isStandalone ? 1 : (parseFloat(displayRate) || 100)
  const previewDisplayRate = effectiveDisplayRate

  const previewPurchases = [
    { usd: 1, label: "$1.00" },
    { usd: 5, label: "$5.00" },
    { usd: 10, label: "$10.00" },
  ]

  const hasChanges = config && (
    parseFloat(displayRate) !== config.usd_to_display_rate
  )

  if (loading) {
    return (
      <div className="space-y-6">
        <Card>
          <CardHeader>
            <Skeleton className="h-6 w-32" />
            <Skeleton className="h-4 w-64 mt-2" />
          </CardHeader>
          <CardContent className="space-y-4">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </CardContent>
        </Card>
      </div>
    )
  }

  const activeBillingTo = game.billing_to || 'player'

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="pb-3 lg:pb-4">
          <CardTitle className="text-base lg:text-lg flex items-center gap-2">
            <Coins className="h-5 w-5" />
            {t("title")}
          </CardTitle>
          <CardDescription className="text-sm lg:text-base">
            {t("description")}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {/* Billing Mode Tabs */}
          <Tabs defaultValue={activeBillingTo} className="w-full">
            <TabsList className="grid w-full grid-cols-2 mb-6">
              <TabsTrigger value="player" className="flex items-center gap-2">
                <CreditCard className="h-4 w-4" />
                {t("payPerUseTab")}
                <Badge
                  variant="default"
                  className={`text-xs ml-1 ${activeBillingTo !== 'player' ? 'invisible' : ''}`}
                >
                  {t("active")}
                </Badge>
              </TabsTrigger>
              <TabsTrigger value="developer" className="flex items-center gap-2">
                <ShoppingCart className="h-4 w-4" />
                {t("iapModeTab")}
                <Badge
                  variant="default"
                  className={`text-xs ml-1 ${activeBillingTo !== 'developer' ? 'invisible' : ''}`}
                >
                  {t("active")}
                </Badge>
              </TabsTrigger>
            </TabsList>

            {/* Pay-per-use Mode Content */}
            <TabsContent value="player" className="space-y-6">
              {/* USD to Display Rate */}
              <div className="space-y-3">
                <Label htmlFor="displayRate" className="text-sm font-medium">
                  {t("displayRateLabel")}
                </Label>
                <div className="flex items-center gap-3">
                  <span className="text-sm text-muted-foreground">1 USD =</span>
                  <Input
                    id="displayRate"
                    type="number"
                    min="1"
                    step="1"
                    value={isStandalone ? "1" : displayRate}
                    onChange={(e) => setDisplayRate(e.target.value)}
                    disabled={!isGameModifiable || isStandalone}
                    className="w-32"
                  />
                  <span className="text-sm text-muted-foreground">{t("displayUnits")}</span>
                </div>
                {isStandalone ? (
                  <p className="text-xs text-muted-foreground">
                    {t("standaloneRateFixed")}
                  </p>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    {t("displayRateHelp")}
                  </p>
                )}
              </div>



              {/* Preview */}
              <div className="space-y-3 pt-4 border-t">
                <div className="flex items-center gap-2">
                  <Info className="h-4 w-4 text-muted-foreground" />
                  <Label className="text-sm font-medium">{t("preview")}</Label>
                </div>
                <div className="bg-muted/50 rounded-lg p-4 space-y-2">
                  {previewPurchases.map(({ usd, label }) => {
                    const display = usd * previewDisplayRate
                    return (
                      <div key={usd} className="flex items-center gap-2 text-sm">
                        <span className="text-muted-foreground w-16">{label}</span>
                        <ArrowRight className="h-3 w-3 text-muted-foreground" />
                        <span className="font-medium">{Math.round(display)} {t("displayUnits")}</span>
                      </div>
                    )
                  })}
                </div>
              </div>

              {!isGameModifiable && !isStandalone && (
                <Alert>
                  <Info className="h-4 w-4" />
                  <AlertDescription>
                    {game.is_suspended ? t("gameSuspended") : t("gameHosted")}
                  </AlertDescription>
                </Alert>
              )}

              {!isStandalone && (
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
              )}
            </TabsContent>

            {/* IAP Mode Content */}
            <TabsContent value="developer" className="space-y-6">
              <div className="text-center py-12">
                <ShoppingCart className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
                <h3 className="text-lg font-medium mb-2">{t("iapModeCurrencyTitle")}</h3>
                <p className="text-sm text-muted-foreground mb-4">{t("iapModeCurrencyDesc")}</p>
                <Badge variant="outline">{t("comingSoon")}</Badge>
              </div>
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>
    </div>
  )
}
