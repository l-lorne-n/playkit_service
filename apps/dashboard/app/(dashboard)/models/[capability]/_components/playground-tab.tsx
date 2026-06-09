"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { useTranslations } from "next-intl"
import { TextPanel } from "./text-panel"
import { ImagePanel } from "./image-panel"
import { VoicePanel } from "./voice-panel"
import { SpeechPanel } from "./speech-panel"
import { ThreeDPanel } from "./three-d-panel"
import type { ModelCapability, ModelRow } from "../_types"
import {
  useCommandPaletteExtras,
  type PaletteItem,
} from "@/components/dashboard-shell/command-palette"
import { useScrollToHash } from "@/components/dashboard-shell/use-scroll-to-hash"

interface Props {
  capability: ModelCapability
  model: ModelRow | null
  hasChannel: boolean
  titleId: string | null
  gameId: string | null
}

/**
 * Playground tab — renders the capability-specific SDK panel.
 *
 * If no channel is selected (`hasChannel === false`), the parent did NOT mount
 * SDKProvider, so calling useSDK from within a panel would throw. We render
 * an explicit empty state instead.
 */
export function PlaygroundTab({
  capability,
  model,
  hasChannel,
  titleId,
  gameId,
}: Props) {
  const t = useTranslations("dashboard.shell")
  const tShell = useTranslations("dashboard.shell.sidebar")
  const router = useRouter()

  useScrollToHash([capability, hasChannel, gameId])

  const paletteItems = React.useMemo<PaletteItem[]>(() => {
    if (!hasChannel) return []
    if (capability !== "text") return []
    const route = `/models/text?tab=playground`
    const parent = [tShell("models.text"), "Playground"]
    return [
      {
        id: `nav:/models/text?tab=playground#param-temperature`,
        label: "Temperature",
        group: "Playground",
        parentPath: parent,
        kind: "navigate",
        keywords: ["temperature", "temp", "randomness", "温度", "随机性"],
        onSelect: () => router.push(`${route}#param-temperature`),
      },
      {
        id: `nav:/models/text?tab=playground#param-max-tokens`,
        label: "Max Tokens",
        group: "Playground",
        parentPath: parent,
        kind: "navigate",
        keywords: ["max", "tokens", "length", "最大", "tokens", "长度"],
        onSelect: () => router.push(`${route}#param-max-tokens`),
      },
      {
        id: `nav:/models/text?tab=playground#param-system-prompt`,
        label: "System Prompt",
        group: "Playground",
        parentPath: parent,
        kind: "navigate",
        keywords: ["system", "prompt", "instruction", "系统", "提示词", "指令"],
        onSelect: () => router.push(`${route}#param-system-prompt`),
      },
    ]
  }, [capability, hasChannel, router, tShell])

  useCommandPaletteExtras(`playground-${capability}`, paletteItems)

  if (!hasChannel || !gameId) {
    return (
      <div className="flex h-[50dvh] items-center justify-center p-10 text-center">
        <div className="max-w-md">
          <h2 className="mb-2 text-sm font-semibold">
            {t("models.playground.noChannel.title")}
          </h2>
          <p className="text-[12px] text-muted-foreground">
            {t("models.playground.noChannel.body")}
          </p>
        </div>
      </div>
    )
  }

  // h-full + min-h-0 so each panel fills exactly the merged pane's playground
  // region (flex-1) without forcing it taller than the viewport. This is what
  // keeps each panel's own composer/input pinned at the visible bottom while its
  // message list scrolls internally — a min-height floor here would instead make
  // the whole pane scroll and push the composer below the fold.
  switch (capability) {
    case "text":
      return (
        <div className="h-full min-h-0">
          <TextPanel model={model} />
        </div>
      )
    case "image":
      return (
        <div className="h-full min-h-0">
          <ImagePanel model={model} />
        </div>
      )
    case "stt":
      return (
        <div className="h-full min-h-0">
          <VoicePanel model={model} />
        </div>
      )
    case "tts":
      return (
        <div className="h-full min-h-0">
          <SpeechPanel model={model} titleId={titleId} />
        </div>
      )
    case "3d":
      return (
        <div className="h-full min-h-0">
          <ThreeDPanel model={model} gameId={gameId} />
        </div>
      )
  }
}
