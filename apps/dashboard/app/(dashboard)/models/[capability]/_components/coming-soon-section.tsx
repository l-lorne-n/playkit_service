"use client"

import { useTranslations } from "next-intl"
import { Badge, Button, Card, CardContent } from "@playkit/ui"
import { Sparkles, AudioWaveform } from "lucide-react"
import type { ModelCapability } from "../_types"

export type ComingSoonVariant = "presets" | "voices"

interface Props {
  variant: ComingSoonVariant
  capability: ModelCapability
}

/**
 * Placeholder section for upcoming capability-specific features:
 *
 *   text + presets → "预调文本生成" / Text Presets
 *   image + presets → "预调图像生成" / Image Presets
 *   voice + voices → "自定义音色" / Custom Voices
 *
 * These are advertised in the sidebar drill so users discover what's planned
 * without us having to maintain a separate roadmap surface. When the feature
 * actually ships, this component is replaced by the real implementation at
 * the same URL (`?tab=presets|voices`) — no nav-data changes needed.
 */
export function ComingSoonSection({ variant, capability }: Props) {
  const t = useTranslations("dashboard.shell.models.comingSoon")

  // Pick the per-(capability,variant) translation namespace.
  // Each maps to a unique title/body in en.json + zh-CN.json.
  const key = resolveKey(variant, capability)
  if (!key) {
    // Fallback: shouldn't happen because page.tsx validates ?tab= per-capability,
    // but keep the page renderable in case of a hand-typed URL.
    return null
  }

  const Icon = variant === "voices" ? AudioWaveform : Sparkles

  return (
    <div className="flex min-h-[50dvh] items-center justify-center">
      <Card className="w-full max-w-lg">
        <CardContent className="flex flex-col items-center gap-4 px-6 py-10 text-center">
          <div className="flex size-12 items-center justify-center rounded-full bg-primary/10 text-primary">
            <Icon className="size-6" />
          </div>
          <div className="space-y-1">
            <h2 className="text-lg font-semibold">{t(`${key}.title`)}</h2>
            <Badge variant="secondary" className="text-xs">
              {t("badge")}
            </Badge>
          </div>
          <p className="max-w-sm text-sm text-muted-foreground">
            {t(`${key}.body`)}
          </p>
          <Button variant="outline" size="sm" disabled>
            {t("notifyMe")}
          </Button>
        </CardContent>
      </Card>
    </div>
  )
}

function resolveKey(
  variant: ComingSoonVariant,
  capability: ModelCapability,
): string | null {
  if (variant === "voices") {
    return capability === "voice" ? "voices" : null
  }
  // variant === "presets"
  if (capability === "text") return "presetsText"
  if (capability === "image") return "presetsImage"
  return null
}
