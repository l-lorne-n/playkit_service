"use client"

import { useState } from "react"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@playkit/ui/tabs"
import { AIMarketplaceSection } from "@/components/ai-marketplace-section"
import { AIPlayground } from "@/components/ai-playground"
import { useTranslations } from "next-intl"
import { Store, FlaskConical } from "lucide-react"

type CapabilityType = "text" | "image" | "voice" | "3d"

interface Game {
  id: string
  name: string
  is_suspended: boolean
  is_hosted: boolean
}

interface AICapabilitySectionProps {
  capabilityType: CapabilityType
  selectedGameId: string | null
  games: Game[]
}

// Maps capability type to the model_type value used in the database
const CAPABILITY_TO_MODEL_TYPE: Record<CapabilityType, string> = {
  text: "text",
  image: "image",
  voice: "transcription",
  "3d": "3d",
}

// Maps capability type to the playground's internal tab value
const CAPABILITY_TO_PLAYGROUND_TAB: Record<CapabilityType, string> = {
  text: "chat",
  image: "image",
  voice: "chat", // Temporarily use chat UI; will iterate to a dedicated voice UI later
  "3d": "3d",
}

export function AICapabilitySection({
  capabilityType,
  selectedGameId,
  games,
}: AICapabilitySectionProps) {
  const t = useTranslations("dashboard.ai")
  const [activeTab, setActiveTab] = useState<string>("models")
  const [testModel, setTestModel] = useState<{ modelName: string; modelType: string } | null>(null)

  const handleTestModel = (modelName: string, modelType: string) => {
    setTestModel({ modelName, modelType })
    setActiveTab("playground")
  }

  const handleModelUsed = () => {
    setTestModel(null)
  }

  const modelTypeFilter = CAPABILITY_TO_MODEL_TYPE[capabilityType]
  const playgroundTab = CAPABILITY_TO_PLAYGROUND_TAB[capabilityType]

  return (
    <div className="space-y-4">
      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
        <TabsList className="grid w-full max-w-md grid-cols-2">
          <TabsTrigger value="models" className="flex items-center gap-2">
            <Store className="h-4 w-4" />
            {t("modelsTab")}
          </TabsTrigger>
          <TabsTrigger value="playground" className="flex items-center gap-2">
            <FlaskConical className="h-4 w-4" />
            {t("playgroundTab")}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="models" className="mt-6">
          <AIMarketplaceSection
            selectedGameId={selectedGameId}
            games={games}
            onTestModel={handleTestModel}
            modelTypeFilter={modelTypeFilter}
          />
        </TabsContent>

        <TabsContent value="playground" className="mt-6">
          <AIPlayground
            selectedGameId={selectedGameId}
            games={games}
            initialModel={testModel}
            onModelUsed={handleModelUsed}
            capabilityType={capabilityType}
            initialTab={playgroundTab}
          />
        </TabsContent>
      </Tabs>
    </div>
  )
}
