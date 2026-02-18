"use client"

import { useState, useEffect, useRef } from "react"
import { Button } from "@playkit/ui"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@playkit/ui"
import { Badge } from "@playkit/ui"
import { Separator } from "@playkit/ui"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@playkit/ui"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@playkit/ui"
import {
  ExternalLink,
  Package,
  Copy,
  Check,
} from "lucide-react"
import { SDK_PLATFORMS } from "@/lib/constants/sdk-platforms"
import { useTranslations } from "next-intl"
import { PlatformIcon, ExamplesSection } from "@/components/sdk"

function CopyableUrl({ url }: { url: string }) {
  const [copied, setCopied] = useState(false)

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch (err) {
      console.error("Failed to copy:", err)
    }
  }

  return (
    <div
      className="bg-muted/50 rounded-lg p-3 flex items-center gap-2 cursor-pointer hover:bg-muted transition-colors group"
      onClick={handleCopy}
    >
      <p className="text-sm font-mono break-all select-all flex-1">{url}</p>
      <button className="flex-shrink-0 p-1 rounded hover:bg-background/50">
        {copied ? (
          <Check className="w-4 h-4 text-green-600" />
        ) : (
          <Copy className="w-4 h-4 text-muted-foreground group-hover:text-foreground transition-colors" />
        )}
      </button>
    </div>
  )
}

// 偏好引擎到 SDK 平台 ID 的映射
const ENGINE_TO_PLATFORM: Record<string, string> = {
  'unity': 'unity',
  'godot': 'godot',
  'unreal': 'unreal',
  'javascript': 'javascript',
}

export function SDKDownloadSectionNew() {
  const t = useTranslations("dashboard.sdk")
  const [selectedPlatform, setSelectedPlatform] = useState<string>('javascript')
  const preferenceApplied = useRef(false)

  // 获取用户偏好引擎并设置默认平台（只执行一次）
  useEffect(() => {
    if (preferenceApplied.current) return

    const fetchPreference = async () => {
      try {
        const response = await fetch("/api/user/preferences")
        const data = await response.json()
        if (data.success && data.preferredEngine) {
          const platformId = ENGINE_TO_PLATFORM[data.preferredEngine]
          // 确保平台可用
          const availablePlatform = SDK_PLATFORMS.find(p => p.id === platformId && p.available)
          if (availablePlatform) {
            setSelectedPlatform(platformId)
          }
        }
        preferenceApplied.current = true
      } catch (error) {
        console.error("Failed to fetch user preferences:", error)
        preferenceApplied.current = true
      }
    }

    fetchPreference()
  }, [])

  const availablePlatforms = SDK_PLATFORMS.filter(p => p.available)
  const comingSoonPlatforms = SDK_PLATFORMS.filter(p => !p.available)

  return (
    <div className="space-y-6">
      {/* Compact Platform Tabs */}
      <Tabs value={selectedPlatform} onValueChange={setSelectedPlatform}>
        <TabsList className="w-full justify-start">
          {availablePlatforms.map((platform) => (
            <TabsTrigger key={platform.id} value={platform.id} className="gap-2">
              <PlatformIcon icon={platform.icon} name={platform.name} size={16} />
              <span className="hidden sm:inline">{platform.name}</span>
            </TabsTrigger>
          ))}
          {comingSoonPlatforms.map((platform) => (
            <TabsTrigger
              key={platform.id}
              value={platform.id}
              disabled
              className="gap-2 opacity-50"
            >
              <PlatformIcon icon={platform.icon} name={platform.name} size={16} grayscale />
              <span className="hidden sm:inline">{platform.name}</span>
              <Badge variant="outline" className="text-[10px] px-1 py-0">{t("comingSoon")}</Badge>
            </TabsTrigger>
          ))}
        </TabsList>

        {availablePlatforms.map((platform) => (
          <TabsContent key={platform.id} value={platform.id} className="mt-4">
            <Card>
              <CardHeader>
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <PlatformIcon icon={platform.icon} name={platform.name} size={40} />
                    <div>
                      <CardTitle className="text-xl">{platform.name} SDK</CardTitle>
                      <CardDescription>{platform.description}</CardDescription>
                    </div>
                  </div>
                </div>
              </CardHeader>

              <CardContent className="space-y-6">
                {/* JavaScript-specific choice buttons */}
                {platform.id === 'javascript' && (
                  <div className="space-y-6">
                    <div className="space-y-4">
                      <div className="text-center space-y-2">
                        <h4 className="font-semibold text-base">{t("jsChoiceTitle")}</h4>
                        <p className="text-sm text-muted-foreground">
                          {t("jsChoiceDesc")}
                        </p>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <Button
                          variant="outline"
                          size="lg"
                          className="h-auto py-6 flex flex-col items-center gap-2"
                          onClick={() => {
                            window.open('https://www.npmjs.com/package/playkit-sdk', '_blank')
                          }}
                        >
                          <span className="text-lg font-semibold">{t("matureDev")}</span>
                          <span className="text-xs text-muted-foreground">
                            {t("matureDevDesc")}
                          </span>
                        </Button>
                        <Button
                          variant="outline"
                          size="lg"
                          className="h-auto py-6 flex flex-col items-center gap-2"
                          onClick={() => {
                            window.open('https://docs.playkit.ai/zh/docs/javascript/vibe-coding', '_blank')
                          }}
                        >
                          <span className="text-lg font-semibold">{t("vibeCoding")}</span>
                          <span className="text-xs text-muted-foreground">
                            {t("vibeDesc")}
                          </span>
                        </Button>
                      </div>
                    </div>
                    {/* Example Projects Section for JavaScript */}
                    <Separator />
                    <ExamplesSection platform={platform.id} />
                  </div>
                )}

                {/* Unreal Engine - GitHub link only */}
                {platform.id === 'unreal' && (
                  <div className="space-y-6">
                    <div className="space-y-4">
                      <div className="text-center space-y-2">
                        <h4 className="font-semibold text-base">{t("ueGithubTitle")}</h4>
                        <p className="text-sm text-muted-foreground">
                          {t("ueGithubDesc")}
                        </p>
                      </div>
                      <div className="flex justify-center">
                        <Button
                          variant="default"
                          size="lg"
                          className="h-auto py-4 px-8"
                          onClick={() => {
                            window.open('https://github.com/PlayKit-ai/PlayKit-UnrealSDK', '_blank')
                          }}
                        >
                          <ExternalLink className="w-4 h-4 mr-2" />
                          {t("viewOnGithub")}
                        </Button>
                      </div>
                    </div>
                    {/* Example Projects Section for Unreal */}
                    <Separator />
                    <ExamplesSection platform={platform.id} />
                  </div>
                )}

                {/* Unity - Git URL install */}
                {platform.id === 'unity' && (
                  <div className="space-y-6">
                    <div className="space-y-4">
                      <div className="space-y-2">
                        <h4 className="font-semibold text-sm">PlayKit SDK</h4>
                        <p className="text-xs text-muted-foreground">Git URL ({t("installInstructions")})</p>
                        <CopyableUrl url="https://gitlab.com/playkit-ai/playkit-unitysdk.git?path=Packages/ai.playkit.sdk" />
                      </div>

                      {/* Steam Addon - button that opens dialog */}
                      <Dialog>
                        <DialogTrigger asChild>
                          <Button variant="outline" className="w-full justify-start gap-3 h-auto py-3">
                            <Package className="w-5 h-5 text-muted-foreground" />
                            <div className="text-left">
                              <div className="font-semibold text-sm">{t("steamAddon")}</div>
                              <div className="text-xs text-muted-foreground">{t("steamAddonDesc")}</div>
                            </div>
                          </Button>
                        </DialogTrigger>
                        <DialogContent>
                          <DialogHeader>
                            <DialogTitle>{t("steamAddon")}</DialogTitle>
                            <DialogDescription>{t("steamAddonDesc")}</DialogDescription>
                          </DialogHeader>
                          <div className="space-y-3">
                            <p className="text-xs text-muted-foreground">Git URL</p>
                            <CopyableUrl url="https://gitlab.com/playkit-ai/playkit-unitysdk.git?path=Packages/ai.playkit.sdk.steam" />
                            <p className="text-xs text-muted-foreground">{t("unityStep3")}</p>
                          </div>
                        </DialogContent>
                      </Dialog>
                    </div>

                    <Separator />

                    <div className="space-y-3">
                      <h4 className="font-semibold text-sm flex items-center gap-2">
                        <Package className="w-4 h-4" />
                        {t("installInstructions")}
                      </h4>
                      <ol className="space-y-3">
                        {[
                          t("unityStep1"),
                          t("unityStep2"),
                          t("unityStep3"),
                        ].map((instruction, index) => (
                          <li key={index} className="flex gap-3">
                            <span className="flex-shrink-0 flex items-center justify-center w-6 h-6 rounded-full bg-primary/10 text-primary text-xs font-semibold">
                              {index + 1}
                            </span>
                            <span className="text-sm text-muted-foreground pt-0.5">
                              {instruction}
                            </span>
                          </li>
                        ))}
                      </ol>
                    </div>

                    {/* Help Section */}
                    <div className="bg-muted rounded-lg p-4">
                      <div className="flex items-start justify-between gap-4">
                        <div className="space-y-1">
                          <h4 className="font-semibold text-sm">{t("needHelp")}</h4>
                          <p className="text-sm text-muted-foreground">
                            {t("helpDesc")}
                          </p>
                        </div>
                        <Button variant="outline" size="sm" disabled>
                          <ExternalLink className="w-3 h-3 mr-1" />
                          {t("viewDocs")}
                        </Button>
                      </div>
                    </div>

                    {/* Example Projects Section */}
                    <Separator />
                    <ExamplesSection platform={platform.id} />
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        ))}
      </Tabs>
    </div>
  )
}
