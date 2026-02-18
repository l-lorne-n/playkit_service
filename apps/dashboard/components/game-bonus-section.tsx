"use client"

import { useState, useEffect, useCallback } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@playkit/ui"
import { Button } from "@playkit/ui"
import { Input } from "@playkit/ui"
import { Label } from "@playkit/ui"
import { Alert, AlertDescription } from "@playkit/ui"
import { Skeleton } from "@playkit/ui"
import { Badge } from "@playkit/ui"
import { toast } from "sonner"
import { useTranslations } from "next-intl"
import { Gift, Loader2, Info, Lock, Unlock, Sparkles } from "lucide-react"
import { Switch } from "@playkit/ui"
import { WalletBalanceAlert } from "@/components/wallet-balance-alert"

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

interface BonusConfig {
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

interface GameBonusSectionProps {
  game: Game
}

export function GameBonusSection({ game }: GameBonusSectionProps) {
  const t = useTranslations("dashboard.bonus")

  const [config, setConfig] = useState<BonusConfig | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  // Display rate for preview
  const [displayRate, setDisplayRate] = useState<number>(100)

  // Bonus configuration state
  const [welcomeBonusEnabled, setWelcomeBonusEnabled] = useState(false)
  const [welcomeBonusUsd, setWelcomeBonusUsd] = useState<string>("0")
  const [dailyBonusEnabled, setDailyBonusEnabled] = useState(false)
  const [dailyBonusUsd, setDailyBonusUsd] = useState<string>("0")

  const isGameModifiable = !game.is_suspended && !game.is_hosted
  const isStandalone = !game.channel_type || game.channel_type === 'standalone'

  // Fetch currency config (which contains bonus settings)
  const fetchConfig = useCallback(async () => {
    setLoading(true)
    try {
      const response = await fetch(`/api/games/${game.id}/currency`)
      if (response.ok) {
        const data = await response.json()
        if (data.config) {
          setConfig(data.config)
          setDisplayRate(data.config.usd_to_display_rate || 100)
          // Set bonus configuration
          setWelcomeBonusEnabled(data.config.welcome_bonus_enabled || false)
          setWelcomeBonusUsd((data.config.welcome_bonus_usd || 0).toString())
          setDailyBonusEnabled(data.config.daily_bonus_enabled || false)
          setDailyBonusUsd((data.config.daily_bonus_usd || 0).toString())
        }
      }
    } catch (error) {
      console.error('Failed to fetch bonus config:', error)
      toast.error(t("fetchFailed"))
    } finally {
      setLoading(false)
    }
  }, [game.id, t])

  useEffect(() => {
    fetchConfig()
  }, [fetchConfig])

  const handleSave = async () => {
    const welcomeUsd = parseFloat(welcomeBonusUsd)
    const dailyUsd = parseFloat(dailyBonusUsd)

    if (welcomeBonusEnabled && (isNaN(welcomeUsd) || welcomeUsd < 0)) {
      toast.error(t("invalidBonusAmount"))
      return
    }

    if (dailyBonusEnabled && (isNaN(dailyUsd) || dailyUsd < 0)) {
      toast.error(t("invalidBonusAmount"))
      return
    }

    setSaving(true)
    try {
      const response = await fetch(`/api/games/${game.id}/currency`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          welcome_bonus_enabled: welcomeBonusEnabled,
          welcome_bonus_usd: welcomeUsd || 0,
          daily_bonus_enabled: dailyBonusEnabled,
          daily_bonus_usd: dailyUsd || 0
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

  const hasChanges = config && (
    welcomeBonusEnabled !== config.welcome_bonus_enabled ||
    parseFloat(welcomeBonusUsd) !== (config.welcome_bonus_usd || 0) ||
    dailyBonusEnabled !== config.daily_bonus_enabled ||
    parseFloat(dailyBonusUsd) !== (config.daily_bonus_usd || 0)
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

  return (
    <div className="space-y-6">
      {/* Main Bonus Configuration Card */}
      <Card>
        <CardHeader className="pb-3 lg:pb-4">
          <CardTitle className="text-base lg:text-lg flex items-center gap-2">
            <Gift className="h-5 w-5" />
            {t("title")}
          </CardTitle>
          <CardDescription className="text-sm lg:text-base">
            {t("description")}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {/* Wallet Balance Alert - show when any bonus is enabled */}
          {(welcomeBonusEnabled || dailyBonusEnabled) && (
            <WalletBalanceAlert />
          )}

          {/* Channel-specific behavior info
          <Alert>
            <Info className="h-4 w-4" />
            <AlertDescription className="text-sm">
              {isStandalone ? (
                <div className="flex items-start gap-2">
                  <Lock className="h-4 w-4 mt-0.5 text-purple-500 shrink-0" />
                  <span>{t("standaloneExclusiveInfo")}</span>
                </div>
              ) : (
                <div className="flex items-start gap-2">
                  <Unlock className="h-4 w-4 mt-0.5 text-blue-500 shrink-0" />
                  <span>{t("channelWalletInfo")}</span>
                </div>
              )}
            </AlertDescription>
          </Alert> */}

          {/* Welcome Bonus */}
          <div className="bg-muted/30 rounded-lg p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="space-y-0.5">
                <Label htmlFor="welcomeBonus" className="text-sm font-medium">
                  {t("welcomeBonus")}
                </Label>
                <p className="text-xs text-muted-foreground">
                  {t("welcomeBonusDesc")}
                </p>
              </div>
              <Switch
                id="welcomeBonus"
                checked={welcomeBonusEnabled}
                onCheckedChange={setWelcomeBonusEnabled}
                disabled={!isGameModifiable}
              />
            </div>
            {welcomeBonusEnabled && (
              <div className="flex items-center gap-3 pt-2">
                <span className="text-sm text-muted-foreground">{t("amount")}:</span>
                <span className="text-sm">$</span>
                <Input
                  type="number"
                  min="0"
                  step="0.01"
                  value={welcomeBonusUsd}
                  onChange={(e) => setWelcomeBonusUsd(e.target.value)}
                  disabled={!isGameModifiable}
                  className="w-24"
                />
                <span className="text-sm text-muted-foreground">USD</span>
                {displayRate > 0 && (
                  <span className="text-xs text-muted-foreground">
                    = {Math.round((parseFloat(welcomeBonusUsd) || 0) * displayRate)} {t("displayUnits")}
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Daily Bonus */}
          <div className="bg-muted/30 rounded-lg p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="space-y-0.5">
                <Label htmlFor="dailyBonus" className="text-sm font-medium">
                  {t("dailyBonus")}
                </Label>
                <p className="text-xs text-muted-foreground">
                  {t("dailyBonusDesc")}
                </p>
              </div>
              <Switch
                id="dailyBonus"
                checked={dailyBonusEnabled}
                onCheckedChange={setDailyBonusEnabled}
                disabled={!isGameModifiable}
              />
            </div>
            {dailyBonusEnabled && (
              <div className="flex items-center gap-3 pt-2">
                <span className="text-sm text-muted-foreground">{t("amount")}:</span>
                <span className="text-sm">$</span>
                <Input
                  type="number"
                  min="0"
                  step="0.01"
                  value={dailyBonusUsd}
                  onChange={(e) => setDailyBonusUsd(e.target.value)}
                  disabled={!isGameModifiable}
                  className="w-24"
                />
                <span className="text-sm text-muted-foreground">USD</span>
                {displayRate > 0 && (
                  <span className="text-xs text-muted-foreground">
                    = {Math.round((parseFloat(dailyBonusUsd) || 0) * displayRate)} {t("displayUnits")}
                  </span>
                )}
              </div>
            )}
          </div>

          {!isGameModifiable && (
            <Alert>
              <Info className="h-4 w-4" />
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

      {/* Future: Promotions Card - Coming Soon */}
      <Card className="opacity-60">
        <CardHeader className="pb-3 lg:pb-4">
          <CardTitle className="text-base lg:text-lg flex items-center gap-2">
            <Sparkles className="h-5 w-5" />
            {t("promotions")}
            <Badge variant="outline" className="text-xs">{t("comingSoon")}</Badge>
          </CardTitle>
          <CardDescription className="text-sm lg:text-base">
            {t("promotionsDesc")}
          </CardDescription>
        </CardHeader>
      </Card>
    </div>
  )
}
