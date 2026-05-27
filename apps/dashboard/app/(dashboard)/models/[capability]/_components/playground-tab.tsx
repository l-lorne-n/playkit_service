"use client"

import * as React from "react"
import { useTranslations } from "next-intl"
import { TextPanel } from "./text-panel"
import { ImagePanel } from "./image-panel"
import { VoicePanel } from "./voice-panel"
import { ThreeDPanel } from "./three-d-panel"
import type { ModelCapability, ModelRow } from "../_types"

interface Props {
  capability: ModelCapability
  model: ModelRow | null
  hasChannel: boolean
  gameId: string | null
}

/**
 * Playground tab — renders the capability-specific SDK panel.
 *
 * If no channel is selected (`hasChannel === false`), the parent did NOT mount
 * SDKProvider, so calling useSDK from within a panel would throw. We render
 * an explicit empty state instead.
 */
export function PlaygroundTab({ capability, model, hasChannel, gameId }: Props) {
  const t = useTranslations("dashboard.shell")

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

  switch (capability) {
    case "text":
      return (
        <div className="h-[70dvh] min-h-[480px]">
          <TextPanel model={model} />
        </div>
      )
    case "image":
      return (
        <div className="min-h-[480px]">
          <ImagePanel model={model} />
        </div>
      )
    case "voice":
      return (
        <div className="min-h-[480px]">
          <VoicePanel model={model} />
        </div>
      )
    case "3d":
      return (
        <div className="min-h-[480px]">
          <ThreeDPanel model={model} gameId={gameId} />
        </div>
      )
  }
}
