"use client"

import * as React from "react"
import { useTranslations, useLocale } from "next-intl"
import {
  ExternalLink,
  Package,
  Copy,
  Check,
  FolderCode,
  Loader2,
} from "lucide-react"
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  Separator,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@playkit/ui"
import Image from "next/image"

/* ------------------------------------------------------------------ */
/*  Platform config                                                    */
/* ------------------------------------------------------------------ */

interface PlatformDef {
  id: string
  name: string
  description: string
  icon: string
  available: boolean
}

const PLATFORMS: PlatformDef[] = [
  { id: "javascript", name: "JavaScript", description: "Web", icon: "/JS_Logo.svg", available: true },
  { id: "unity", name: "Unity", description: "C#", icon: "/Unity_logo.svg", available: true },
  { id: "godot", name: "Godot", description: "GDScript", icon: "/Godot_icon.svg", available: true },
  { id: "unreal", name: "Unreal Engine", description: "Blueprint", icon: "/UE-Icon-2023-Black.svg", available: true },
]

/* ------------------------------------------------------------------ */
/*  Shared helpers                                                     */
/* ------------------------------------------------------------------ */

function CopyableUrl({ url }: { url: string }) {
  const [copied, setCopied] = React.useState(false)

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch { /* ignore */ }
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

function PlatformIcon({ icon, name, size = 24, grayscale = false }: { icon: string; name: string; size?: number; grayscale?: boolean }) {
  return (
    <Image
      src={icon}
      alt={`${name} logo`}
      width={size}
      height={size}
      className={grayscale ? "grayscale" : ""}
    />
  )
}

/* ------------------------------------------------------------------ */
/*  Examples section                                                   */
/* ------------------------------------------------------------------ */

interface SDKExample {
  id: string
  title: string
  description: string | { zh?: string; en?: string }
  github_url: string
}

function parseI18nText(text: string | { zh?: string; en?: string } | undefined, locale: string): string {
  if (!text) return ""
  if (typeof text === "string") return text
  return text[locale as keyof typeof text] || text["en"] || Object.values(text)[0] || ""
}

function ExamplesSection({ platform }: { platform: string }) {
  const t = useTranslations("dashboard.sdk")
  const locale = useLocale()
  const [examples, setExamples] = React.useState<SDKExample[]>([])
  const [loading, setLoading] = React.useState(true)

  React.useEffect(() => {
    const fetchExamples = async () => {
      setLoading(true)
      try {
        const response = await fetch("/sdk-examples.json")
        if (response.ok) {
          const data = await response.json()
          setExamples(data[platform] || [])
        }
      } catch {
        setExamples([])
      } finally {
        setLoading(false)
      }
    }
    fetchExamples()
  }, [platform])

  if (loading) {
    return (
      <div className="flex items-center gap-2 text-sm text-muted-foreground py-4">
        <Loader2 className="w-4 h-4 animate-spin" />
      </div>
    )
  }

  if (examples.length === 0) return null

  return (
    <div className="space-y-4">
      <div className="space-y-1">
        <h4 className="font-semibold text-sm flex items-center gap-2">
          <FolderCode className="w-4 h-4" />
          {t("exampleProjects")}
        </h4>
        <p className="text-sm text-muted-foreground">{t("exampleProjectsDesc")}</p>
      </div>
      <div className="grid gap-3">
        {examples.map((example) => (
          <div
            key={example.id}
            className="flex items-center justify-between p-3 border rounded-lg hover:bg-muted/50 transition-colors"
          >
            <div className="space-y-0.5">
              <div className="font-medium text-sm">{example.title}</div>
              <div className="text-xs text-muted-foreground">
                {parseI18nText(example.description, locale)}
              </div>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => window.open(example.github_url, "_blank")}
            >
              <ExternalLink className="w-3 h-3 mr-1" />
              GitHub
            </Button>
          </div>
        ))}
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/*  Root component                                                     */
/* ------------------------------------------------------------------ */

export function SdkPageClient() {
  const t = useTranslations("dashboard.sdk")

  const available = PLATFORMS.filter((p) => p.available)
  const comingSoon = PLATFORMS.filter((p) => !p.available)

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-semibold">{t("title")}</h1>
        <p className="text-[13px] text-muted-foreground">{t("subtitle")}</p>
      </div>

      <Tabs defaultValue="javascript">
        <TabsList className="w-full justify-start">
          {available.map((p) => (
            <TabsTrigger key={p.id} value={p.id} className="gap-2">
              <PlatformIcon icon={p.icon} name={p.name} size={16} />
              <span className="hidden sm:inline">{p.name}</span>
            </TabsTrigger>
          ))}
          {comingSoon.map((p) => (
            <TabsTrigger key={p.id} value={p.id} disabled className="gap-2 opacity-50">
              <PlatformIcon icon={p.icon} name={p.name} size={16} grayscale />
              <span className="hidden sm:inline">{p.name}</span>
              <Badge variant="outline" className="text-[10px] px-1 py-0">
                {t("comingSoon")}
              </Badge>
            </TabsTrigger>
          ))}
        </TabsList>

        {available.map((p) => (
          <TabsContent key={p.id} value={p.id} className="mt-4">
            <Card>
              <CardHeader>
                <div className="flex items-center gap-3">
                  <PlatformIcon icon={p.icon} name={p.name} size={40} />
                  <div>
                    <CardTitle className="text-xl">{p.name} SDK</CardTitle>
                    <CardDescription>{p.description}</CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-6">
                {p.id === "javascript" && <JavaScriptContent />}
                {p.id === "unity" && <UnityContent />}
                {p.id === "godot" && <GodotContent />}
                {p.id === "unreal" && <UnrealContent />}
              </CardContent>
            </Card>
          </TabsContent>
        ))}
      </Tabs>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/*  JavaScript                                                         */
/* ------------------------------------------------------------------ */

function JavaScriptContent() {
  const t = useTranslations("dashboard.sdk")

  return (
    <div className="space-y-6">
      <div className="space-y-4">
        <div className="text-center space-y-2">
          <h4 className="font-semibold text-base">{t("jsChoiceTitle")}</h4>
          <p className="text-sm text-muted-foreground">{t("jsChoiceDesc")}</p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Button
            variant="outline"
            size="lg"
            className="h-auto py-6 flex flex-col items-center gap-2"
            onClick={() => window.open("https://www.npmjs.com/package/playkit-sdk", "_blank")}
          >
            <span className="text-lg font-semibold">{t("matureDev")}</span>
            <span className="text-xs text-muted-foreground">{t("matureDevDesc")}</span>
          </Button>
          <Button
            variant="outline"
            size="lg"
            className="h-auto py-6 flex flex-col items-center gap-2"
            onClick={() => window.open("https://docs.playkit.ai/zh/docs/javascript/vibe-coding", "_blank")}
          >
            <span className="text-lg font-semibold">{t("vibeCoding")}</span>
            <span className="text-xs text-muted-foreground">{t("vibeDesc")}</span>
          </Button>
        </div>
      </div>
      <Separator />
      <ExamplesSection platform="javascript" />
    </div>
  )
}

/* ------------------------------------------------------------------ */
/*  Unity                                                              */
/* ------------------------------------------------------------------ */

function UnityContent() {
  const t = useTranslations("dashboard.sdk")

  return (
    <div className="space-y-6">
      <div className="space-y-4">
        <div className="space-y-2">
          <h4 className="font-semibold text-sm">PlayKit SDK</h4>
          <p className="text-xs text-muted-foreground">Git URL ({t("installInstructions")})</p>
          <CopyableUrl url="https://gitlab.com/playkit-ai/playkit-unitysdk.git?path=Packages/ai.playkit.sdk" />
        </div>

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
          {[t("unityStep1"), t("unityStep2"), t("unityStep3")].map((instruction, index) => (
            <li key={index} className="flex gap-3">
              <span className="flex-shrink-0 flex items-center justify-center w-6 h-6 rounded-full bg-primary/10 text-primary text-xs font-semibold">
                {index + 1}
              </span>
              <span className="text-sm text-muted-foreground pt-0.5">{instruction}</span>
            </li>
          ))}
        </ol>
      </div>

      <div className="bg-muted rounded-lg p-4">
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1">
            <h4 className="font-semibold text-sm">{t("needHelp")}</h4>
            <p className="text-sm text-muted-foreground">{t("helpDesc")}</p>
          </div>
          <Button variant="outline" size="sm" onClick={() => window.open("https://docs.playkit.ai", "_blank")}>
            <ExternalLink className="w-3 h-3 mr-1" />
            {t("viewDocs")}
          </Button>
        </div>
      </div>

      <Separator />
      <ExamplesSection platform="unity" />
    </div>
  )
}

/* ------------------------------------------------------------------ */
/*  Godot                                                              */
/* ------------------------------------------------------------------ */

const GODOT_REPO_URL = "https://github.com/PlayKit-ai/PlayKit-GodotSDK"
const GODOT_DOWNLOAD_URL =
  "https://github.com/PlayKit-ai/PlayKit-GodotSDK/archive/refs/tags/v0.0.1.zip"

function GodotContent() {
  const t = useTranslations("dashboard.sdk")

  return (
    <div className="space-y-6">
      <div className="space-y-4">
        <div className="text-center space-y-2">
          <h4 className="font-semibold text-base">{t("godotGithubTitle")}</h4>
          <p className="text-sm text-muted-foreground">{t("godotGithubDesc")}</p>
        </div>
        <div className="flex flex-col sm:flex-row justify-center gap-3">
          <Button
            variant="default"
            size="lg"
            className="h-auto py-4 px-8"
            onClick={() => window.open(GODOT_DOWNLOAD_URL, "_blank")}
          >
            <Package className="w-4 h-4 mr-2" />
            {t("download")} v0.0.1
          </Button>
          <Button
            variant="outline"
            size="lg"
            className="h-auto py-4 px-8"
            onClick={() => window.open(GODOT_REPO_URL, "_blank")}
          >
            <ExternalLink className="w-4 h-4 mr-2" />
            {t("viewOnGithub")}
          </Button>
        </div>
      </div>

      <Separator />

      <div className="space-y-3">
        <h4 className="font-semibold text-sm flex items-center gap-2">
          <Package className="w-4 h-4" />
          {t("installInstructions")}
        </h4>
        <ol className="space-y-3">
          {[t("godotStep1"), t("godotStep2"), t("godotStep3")].map((instruction, index) => (
            <li key={index} className="flex gap-3">
              <span className="flex-shrink-0 flex items-center justify-center w-6 h-6 rounded-full bg-primary/10 text-primary text-xs font-semibold">
                {index + 1}
              </span>
              <span className="text-sm text-muted-foreground pt-0.5">{instruction}</span>
            </li>
          ))}
        </ol>
      </div>

      <div className="bg-muted rounded-lg p-4">
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1">
            <h4 className="font-semibold text-sm">{t("needHelp")}</h4>
            <p className="text-sm text-muted-foreground">{t("helpDesc")}</p>
          </div>
          <Button variant="outline" size="sm" onClick={() => window.open("https://docs.playkit.ai", "_blank")}>
            <ExternalLink className="w-3 h-3 mr-1" />
            {t("viewDocs")}
          </Button>
        </div>
      </div>

      <Separator />
      <ExamplesSection platform="godot" />
    </div>
  )
}

/* ------------------------------------------------------------------ */
/*  Unreal                                                             */
/* ------------------------------------------------------------------ */

function UnrealContent() {
  const t = useTranslations("dashboard.sdk")

  return (
    <div className="space-y-6">
      <div className="space-y-4">
        <div className="text-center space-y-2">
          <h4 className="font-semibold text-base">{t("ueGithubTitle")}</h4>
          <p className="text-sm text-muted-foreground">{t("ueGithubDesc")}</p>
        </div>
        <div className="flex justify-center">
          <Button
            variant="default"
            size="lg"
            className="h-auto py-4 px-8"
            onClick={() => window.open("https://github.com/PlayKit-ai/PlayKit-UnrealSDK", "_blank")}
          >
            <ExternalLink className="w-4 h-4 mr-2" />
            {t("viewOnGithub")}
          </Button>
        </div>
      </div>
      <Separator />
      <ExamplesSection platform="unreal" />
    </div>
  )
}
