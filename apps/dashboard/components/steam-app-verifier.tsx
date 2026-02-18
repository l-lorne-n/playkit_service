"use client"

import { useState, useCallback } from "react"
import { Card, CardContent } from "@playkit/ui"
import { Input } from "@playkit/ui"
import { Button } from "@playkit/ui"
import { Label } from "@playkit/ui"
import { Badge } from "@playkit/ui"
import { Loader2, CheckCircle, XCircle, ExternalLink } from "lucide-react"
import { useTranslations } from "next-intl"
import Image from "next/image"

export interface SteamAppInfo {
  valid: boolean
  appId: number
  name: string
  shortDescription: string
  headerImage: string
  genres: string[]
  developers: string[]
  publishers: string[]
  releaseDate: string | null
  comingSoon: boolean
  type: string
  fullGame?: { appId: string; name: string }
  cached?: boolean
}

interface SteamAppVerifierProps {
  onVerified?: (info: SteamAppInfo) => void
  onConfirm?: (appId: string) => void
  onChange?: (appId: string) => void
  initialAppId?: string
  disabled?: boolean
  showConfirmButton?: boolean
}

export function SteamAppVerifier({
  onVerified,
  onConfirm,
  onChange,
  initialAppId = "",
  disabled = false,
  showConfirmButton = true,
}: SteamAppVerifierProps) {
  const t = useTranslations("dashboard.auth")
  const [appId, setAppId] = useState(initialAppId)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [appInfo, setAppInfo] = useState<SteamAppInfo | null>(null)

  const verifyAppId = useCallback(async () => {
    if (!appId || !/^\d+$/.test(appId)) {
      setError(t("invalidAppId"))
      return
    }

    setLoading(true)
    setError(null)

    try {
      const response = await fetch(`/api/steam/app-details?appid=${appId}`)
      const data = await response.json()

      if (!response.ok || !data.valid) {
        setError(data.error || t("appNotFound"))
        setAppInfo(null)
        return
      }

      setAppInfo(data)
      onVerified?.(data)
    } catch (err) {
      setError(t("verificationFailed"))
      setAppInfo(null)
    } finally {
      setLoading(false)
    }
  }, [appId, onVerified, t])

  const handleConfirm = useCallback(() => {
    // Allow confirmation even without verification (e.g., for test App IDs like 480)
    onConfirm?.(appId)
  }, [appId, onConfirm])

  // Map Steam type to display label
  const getTypeLabel = (type: string) => {
    const typeMap: Record<string, string> = {
      game: "Game",
      demo: "Demo",
      dlc: "DLC",
      mod: "Mod",
      video: "Video",
      music: "Music",
    }
    return typeMap[type] || type
  }

  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        <div className="flex-1">
          <Label htmlFor="steam-app-id">{t("steamAppId")}</Label>
          <Input
            id="steam-app-id"
            type="text"
            placeholder={t("steamAppIdPlaceholder")}
            value={appId}
            onChange={(e) => {
              const value = e.target.value.replace(/\D/g, "")
              setAppId(value)
              setAppInfo(null)
              setError(null)
              onChange?.(value)
            }}
            onBlur={() => {
              // Auto-verify when focus leaves the input
              if (appId && !appInfo && !loading) {
                verifyAppId()
              }
            }}
            disabled={disabled || loading}
          />
        </div>
        <Button
          onClick={verifyAppId}
          disabled={disabled || loading || !appId}
          className="mt-6"
          variant="outline"
        >
          {loading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin mr-2" />
              {t("verifying")}
            </>
          ) : (
            t("verifyAppId")
          )}
        </Button>
      </div>

      {error && (
        <div className="flex items-center gap-2 text-yellow-600 dark:text-yellow-500">
          <XCircle className="h-4 w-4" />
          <span className="text-sm">
            {error} {t("verificationOptional")}
          </span>
        </div>
      )}

      {appInfo && (
        <Card className="bg-muted/50">
          <CardContent className="pt-4">
            <div className="flex gap-4">
              {appInfo.headerImage && (
                <div className="flex-shrink-0">
                  <Image
                    src={appInfo.headerImage}
                    alt={appInfo.name}
                    width={184}
                    height={69}
                    className="rounded"
                    unoptimized
                  />
                </div>
              )}
              <div className="flex-1 space-y-2 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <CheckCircle className="h-4 w-4 text-green-600 flex-shrink-0" />
                  <h4 className="font-medium truncate">{appInfo.name}</h4>
                  <Badge variant="secondary" className="text-xs">
                    {getTypeLabel(appInfo.type)}
                  </Badge>
                </div>

                {appInfo.shortDescription && (
                  <p className="text-sm text-muted-foreground line-clamp-2">
                    {appInfo.shortDescription}
                  </p>
                )}

                <div className="flex items-center gap-4 text-xs text-muted-foreground flex-wrap">
                  {appInfo.developers.length > 0 && (
                    <span>
                      {t("appDeveloper")}: {appInfo.developers.join(", ")}
                    </span>
                  )}
                  {appInfo.releaseDate && (
                    <span>
                      {appInfo.comingSoon ? t("comingSoon") : t("appReleaseDate")}:{" "}
                      {appInfo.releaseDate}
                    </span>
                  )}
                </div>

                {appInfo.fullGame && (
                  <div className="text-xs text-muted-foreground">
                    Full game: {appInfo.fullGame.name} (App ID: {appInfo.fullGame.appId})
                  </div>
                )}

                <div className="flex items-center gap-2 pt-1">
                  <a
                    href={`https://store.steampowered.com/app/${appInfo.appId}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
                  >
                    {t("viewOnSteam")} <ExternalLink className="h-3 w-3" />
                  </a>
                </div>

                {showConfirmButton && onConfirm && (
                  <Button onClick={handleConfirm} className="mt-2" size="sm">
                    {t("confirmAppId")}
                  </Button>
                )}
              </div>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
