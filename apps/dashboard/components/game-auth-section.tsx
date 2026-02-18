"use client"

import { useState, useEffect } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@playkit/ui"
import { Button } from "@playkit/ui"
import { Input } from "@playkit/ui"
import { Label } from "@playkit/ui"
import { toast } from "sonner"
import { useTranslations } from "next-intl"
import { SectionHeader } from "@playkit/ui"
import { Mail, Gamepad2 } from "lucide-react"
import { StatusInfoCard } from "@playkit/ui"
import { SteamAppVerifier } from "@/components/steam-app-verifier"

// All possible channel types
type AllDistributionChannel = 'standalone' | 'steam_release' | 'steam_demo' | 'steam_playtest' | 'ios' | 'android' | 'xbox' | 'playstation' | 'nintendo' | 'epic'

interface Game {
  id: string
  name: string
  is_suspended: boolean
  is_hosted: boolean
  enable_steam_auth?: boolean
  steam_app_id?: string | null
  steam_web_api_key?: string | null
  channel_type?: AllDistributionChannel
}

interface GameAuthSectionProps {
  game: Game
}

export function GameAuthSection({ game }: GameAuthSectionProps) {
  const t = useTranslations("dashboard.auth")
  const [steamAppId, setSteamAppId] = useState(game.steam_app_id ?? "")
  const [steamApiKey, setSteamApiKey] = useState("")
  const [updatingSteamSettings, setUpdatingSteamSettings] = useState(false)
  const [isSteamAppVerified, setIsSteamAppVerified] = useState(!!game.steam_app_id)

  // Sync state with props when game changes (e.g., after save + reload)
  useEffect(() => {
    setSteamAppId(game.steam_app_id ?? "")
    setSteamApiKey("") // Always reset API key input for security
    setIsSteamAppVerified(!!game.steam_app_id) // If game already has App ID, consider it verified
  }, [game.steam_app_id])

  const isGameModifiable = !game.is_suspended && !game.is_hosted
  const isSteamChannel = game.channel_type?.startsWith('steam_') ?? false

  const handleSaveSteamConfig = async () => {
    // For Steam channel, authentication is always enabled
    if (!steamAppId) {
      toast.error(t("enterSteamAppId"))
      return
    }
    if (!game.steam_web_api_key && !steamApiKey) {
      toast.error(t("enterSteamApiKey"))
      return
    }

    setUpdatingSteamSettings(true)
    try {
      const body: any = {
        steam_app_id: steamAppId || null,
      }

      if (steamApiKey) {
        body.steam_web_api_key = steamApiKey
      }

      const response = await fetch(`/api/games/${game.id}/settings`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
      })

      if (!response.ok) {
        const data = await response.json()
        throw new Error(data.error || 'Failed to update Steam settings')
      }

      toast.success(t("steamConfigUpdated"))
      setTimeout(() => window.location.reload(), 500)
    } catch (error: any) {
      toast.error(error.message || t("updateFailed"))
      console.error('Error updating Steam settings:', error)
    } finally {
      setUpdatingSteamSettings(false)
    }
  }

  // Standalone channel - Basic Login enabled, Steam Login disabled
  if (!isSteamChannel) {
    return (
      <div className="space-y-6">
        <SectionHeader title={t("title")} subtitle={t("subtitle")} />

        <Card>
          <CardHeader className="pb-3 lg:pb-4">
            <CardTitle className="text-base lg:text-lg">{t("loginMethods")}</CardTitle>
            <CardDescription className="text-sm lg:text-base">{t("loginMethodsDesc")}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {/* Basic Login - Enabled for Standalone */}
            <StatusInfoCard
              icon={Mail}
              title={t("basicLogin")}
              description={t("basicLoginDesc")}
              enabled={true}
            />

            {/* Steam Login - Disabled for Standalone */}
            <StatusInfoCard
              icon={Gamepad2}
              title={t("steamLogin")}
              description={t("steamLoginDesc")}
              enabled={false}
              badge={t("steamChannelOnly")}
            />
          </CardContent>
        </Card>
      </div>
    )
  }

  // Steam channel - Steam Login enabled, Basic Login disabled
  return (
    <div className="space-y-6">
      <SectionHeader title={t("title")} subtitle={t("subtitle")} />

      {/* Login Methods Card */}
      <Card>
        <CardHeader className="pb-3 lg:pb-4">
          <CardTitle className="text-base lg:text-lg">{t("loginMethods")}</CardTitle>
          <CardDescription className="text-sm lg:text-base">{t("loginMethodsDesc")}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {/* Basic Login - Disabled for Steam */}
          <StatusInfoCard
            icon={Mail}
            title={t("basicLogin")}
            description={t("basicLoginDesc")}
            enabled={false}
            badge={t("standaloneOnly")}
          />

          {/* Steam Login - Enabled for Steam */}
          <StatusInfoCard
            icon={Gamepad2}
            title={t("steamLogin")}
            description={t("steamLoginDesc")}
            enabled={true}
          />
        </CardContent>
      </Card>

      {/* Steam Configuration Card */}
      <Card>
        <CardHeader className="pb-3 lg:pb-4">
          <CardTitle className="text-base lg:text-lg">{t("steamConfig")}</CardTitle>
          <CardDescription className="text-sm lg:text-base">{t("steamConfigDesc")}</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            <SteamAppVerifier
              key={`${game.id}-${steamAppId}`}
              initialAppId={steamAppId}
              onChange={(appId) => {
                // Update parent state when App ID changes
                setSteamAppId(appId)
              }}
              onVerified={(appInfo) => {
                // Update state when app is verified (optional)
                setSteamAppId(appInfo.appId.toString())
              }}
              showConfirmButton={false}
              disabled={!isGameModifiable || updatingSteamSettings}
            />

            <div className="space-y-2">
              <Label htmlFor="steam-api-key" className="text-sm">
                {t("steamWebApiKey")} <span className="text-red-500">*</span>
              </Label>
              <Input
                id="steam-api-key"
                type="password"
                placeholder={game.steam_web_api_key ? t("steamApiKeyPlaceholderUpdate") : t("steamWebApiKeyPlaceholder")}
                value={steamApiKey}
                onChange={(e) => setSteamApiKey(e.target.value)}
                disabled={!isGameModifiable || updatingSteamSettings}
                className="max-w-md"
              />
              <p className="text-xs text-gray-500">
                {t("steamApiKeyHelp").split("Steam Web API Key")[0]}
                <a href="https://steamcommunity.com/dev/apikey" target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline">Steam Web API Key</a>
                {t("steamApiKeyHelp").split("Steam Web API Key")[1] || ""}
              </p>
            </div>

            <div className="pt-2">
              <Button
                onClick={handleSaveSteamConfig}
                disabled={!isGameModifiable || updatingSteamSettings || !steamAppId}
                size="sm"
              >
                {updatingSteamSettings ? t("saving") : t("saveSteamConfig")}
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
