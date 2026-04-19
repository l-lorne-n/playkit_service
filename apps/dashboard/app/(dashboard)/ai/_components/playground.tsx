"use client"

import * as React from "react"
import { useTranslations } from "next-intl"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@playkit/ui"
import {
  Cuboid,
  Image as ImageIcon,
  MessageSquare,
  Scale,
  Volume2,
} from "lucide-react"
import { ChatPanel } from "./chat-panel"
import { ImagePanel } from "./image-panel"
import { VoicePanel } from "./voice-panel"
import { ThreeDPanel } from "./three-d-panel"
import { ComparePanel } from "./compare-panel"
import type { ModelRow, AiStudioMode } from "../_types"

interface Props {
  mode: AiStudioMode
  onModeChange: (mode: AiStudioMode) => void
  primaryModel: ModelRow | null
  allModels: ModelRow[]
  temperature: number
  maxTokens: number
  systemPrompt: string
  onTokensUsed: (input: number, output: number) => void
  chatInputRef: React.RefObject<HTMLTextAreaElement | null>
  onSampleUserMessageChange: (msg: string) => void
}

export function Playground({
  mode,
  onModeChange,
  primaryModel,
  allModels,
  temperature,
  maxTokens,
  systemPrompt,
  onTokensUsed,
  chatInputRef,
  onSampleUserMessageChange,
}: Props) {
  const t = useTranslations("dashboard.aiStudio.mode")

  const textModels = React.useMemo(
    () => allModels.filter((m) => m.modelType === "text"),
    [allModels],
  )

  return (
    <Tabs
      value={mode}
      onValueChange={(v) => onModeChange(v as AiStudioMode)}
      className="flex h-full flex-col"
    >
      <div className="flex h-10 items-center border-b px-3">
        <TabsList className="h-8">
          <TabsTrigger value="chat" className="h-7 gap-1 text-[11px]">
            <MessageSquare className="h-3 w-3" />
            {t("chat")}
          </TabsTrigger>
          <TabsTrigger value="image" className="h-7 gap-1 text-[11px]">
            <ImageIcon className="h-3 w-3" />
            {t("image")}
          </TabsTrigger>
          <TabsTrigger value="voice" className="h-7 gap-1 text-[11px]">
            <Volume2 className="h-3 w-3" />
            {t("voice")}
          </TabsTrigger>
          <TabsTrigger value="3d" className="h-7 gap-1 text-[11px]">
            <Cuboid className="h-3 w-3" />
            {t("threeD")}
          </TabsTrigger>
          <TabsTrigger value="compare" className="h-7 gap-1 text-[11px]">
            <Scale className="h-3 w-3" />
            {t("compare")}
          </TabsTrigger>
        </TabsList>
      </div>

      <TabsContent value="chat" className="m-0 flex-1 data-[state=inactive]:hidden">
        <ChatPanel
          model={primaryModel}
          temperature={temperature}
          maxTokens={maxTokens}
          systemPrompt={systemPrompt}
          onTokensUsed={onTokensUsed}
          inputRef={chatInputRef}
          onSampleUserMessageChange={onSampleUserMessageChange}
        />
      </TabsContent>
      <TabsContent value="image" className="m-0 flex-1 data-[state=inactive]:hidden">
        <ImagePanel model={primaryModel} />
      </TabsContent>
      <TabsContent value="voice" className="m-0 flex-1 data-[state=inactive]:hidden">
        <VoicePanel model={primaryModel} />
      </TabsContent>
      <TabsContent value="3d" className="m-0 flex-1 data-[state=inactive]:hidden">
        <ThreeDPanel model={primaryModel} />
      </TabsContent>
      <TabsContent value="compare" className="m-0 flex-1 data-[state=inactive]:hidden">
        <ComparePanel
          primaryModel={primaryModel}
          allTextModels={textModels}
          temperature={temperature}
          maxTokens={maxTokens}
          systemPrompt={systemPrompt}
        />
      </TabsContent>
    </Tabs>
  )
}
