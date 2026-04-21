"use client"

import * as React from "react"
import { Layers } from "lucide-react"
import { Button } from "@playkit/ui"
import { ChatPanel } from "./chat-panel"
import { ImagePanel } from "./image-panel"
import { VoicePanel } from "./voice-panel"
import { ThreeDPanel } from "./three-d-panel"
import { ComparePanel } from "./compare-panel"
import type { ModelCapability, ModelRow, Workspace } from "../_types"

interface Props {
  capability: ModelCapability
  workspace: Workspace
  primaryModel: ModelRow | null
  allModels: ModelRow[]
  temperature: number
  maxTokens: number
  systemPrompt: string
  onTokensUsed: (input: number, output: number) => void
  chatInputRef: React.RefObject<HTMLTextAreaElement | null>
  onWorkspaceChange: (ws: Workspace) => void
}

export function Playground({
  capability,
  workspace,
  primaryModel,
  allModels,
  temperature,
  maxTokens,
  systemPrompt,
  onTokensUsed,
  chatInputRef,
  onWorkspaceChange,
}: Props) {
  const textModels = React.useMemo(
    () => allModels.filter((m) => m.modelType === "text"),
    [allModels],
  )

  // Show the compare toggle when text capability or already in compare mode
  // (so users can exit compare even with a non-text model selected).
  const showCompareToggle = capability === "text" || workspace === "compare"

  const compareToggle = showCompareToggle ? (
    <div className="flex h-10 items-center justify-end border-b px-3">
      <Button
        variant={workspace === "compare" ? "default" : "outline"}
        size="sm"
        className="h-7 gap-1 text-[11px]"
        onClick={() => onWorkspaceChange(workspace === "compare" ? "single" : "compare")}
      >
        <Layers className="h-3 w-3" />
        {workspace === "compare" ? "Exit Compare" : "Compare"}
      </Button>
    </div>
  ) : null

  if (workspace === "compare") {
    return (
      <div className="flex h-full flex-col">
        {compareToggle}
        <div className="flex min-h-0 flex-1 flex-col">
          <ComparePanel
            primaryModel={primaryModel}
            allTextModels={textModels}
            temperature={temperature}
            maxTokens={maxTokens}
            systemPrompt={systemPrompt}
          />
        </div>
      </div>
    )
  }

  return (
    <div className="flex h-full flex-col">
      {compareToggle}
      <div className="flex min-h-0 flex-1 flex-col">
        {(() => {
          switch (capability) {
            case "image":
              return <ImagePanel model={primaryModel} />
            case "voice":
              return <VoicePanel model={primaryModel} />
            case "3d":
              return <ThreeDPanel model={primaryModel} />
            case "text":
            default:
              return (
                <ChatPanel
                  model={primaryModel}
                  temperature={temperature}
                  maxTokens={maxTokens}
                  systemPrompt={systemPrompt}
                  onTokensUsed={onTokensUsed}
                  inputRef={chatInputRef}
                />
              )
          }
        })()}
      </div>
    </div>
  )
}
