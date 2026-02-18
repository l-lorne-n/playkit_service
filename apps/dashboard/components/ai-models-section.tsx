"use client"

import { useState } from "react"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@playkit/ui/tabs"
import { AIMarketplaceSection } from "@/components/ai-marketplace-section"
import { AIPlayground } from "@/components/ai-playground"
import { useTranslations } from "next-intl"
import { Store, FlaskConical } from "lucide-react"

interface Game {
  id: string
  name: string
  is_suspended: boolean
  is_hosted: boolean
}

interface AIModelsSectionProps {
  selectedGameId: string | null
  games: Game[]
  initialTab?: "models" | "playground"
  initialModel?: { modelName: string; modelType: string } | null
  onModelUsed?: () => void
}

export function AIModelsSection({
  selectedGameId,
  games,
  initialTab = "models",
  initialModel,
  onModelUsed,
}: AIModelsSectionProps) {
  const t = useTranslations("dashboard.ai")
  const [activeTab, setActiveTab] = useState<string>(initialTab)
  const [testModel, setTestModel] = useState<{ modelName: string; modelType: string } | null>(initialModel || null)

  // Handle test model from marketplace - switch to playground tab
  const handleTestModel = (modelName: string, modelType: string) => {
    setTestModel({ modelName, modelType })
    setActiveTab("playground")
  }

  // Clear test model after it's been used
  const handleModelUsed = () => {
    setTestModel(null)
    onModelUsed?.()
  }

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
          />
        </TabsContent>

        <TabsContent value="playground" className="mt-6">
          <AIPlayground
            selectedGameId={selectedGameId}
            games={games}
            initialModel={testModel}
            onModelUsed={handleModelUsed}
          />
        </TabsContent>
      </Tabs>
    </div>
  )
}
