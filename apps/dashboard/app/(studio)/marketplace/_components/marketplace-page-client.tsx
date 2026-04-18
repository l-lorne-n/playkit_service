"use client"

import { useState, useEffect } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@playkit/ui"
import { Button } from "@playkit/ui"
import { Badge } from "@playkit/ui"
import { Input } from "@playkit/ui"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@playkit/ui"
import { LoadingSpinner } from "@playkit/ui"
import { ModelIcon } from "@/components/model-icon"
import { ModelSpeedIndicator } from "@/components/model-speed-indicator"
import { toast } from "sonner"
import { motion, AnimatePresence } from "framer-motion"
import {
  Bot,
  Plus,
  Search,
  Check,
  Info,
} from "lucide-react"
import { cn } from "@playkit/ui"
import { useRegion } from "@/hooks/use-region"
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@playkit/ui"
import { useTranslations } from "next-intl"

interface PlatformModelTemplate {
  id: string
  model_name: string
  corresponding_model_name: string
  base_url: string
  usd_cost_per_call: number
  input_cost_usd_per_mtok: number
  output_cost_usd_per_mtok: number
  billing_mode: 'token' | 'call' | 'hybrid'
  model_type?: 'text' | 'image' | 'transcription'
  model_description?: string
  series?: string
  icon?: string | null
  speed?: number
  is_active: boolean
}

interface MarketplacePageClientProps {
  gameId: string
  gameName: string
  isSuspended: boolean
  isHosted: boolean
}

export function MarketplacePageClient({
  gameId,
  gameName,
  isSuspended,
  isHosted,
}: MarketplacePageClientProps) {
  const t = useTranslations("dashboard.marketplace")
  const [templates, setTemplates] = useState<PlatformModelTemplate[]>([])
  const [gameEndpoints, setGameEndpoints] = useState<Set<string>>(new Set())
  const [loading, setLoading] = useState(true)
  const [searchTerm, setSearchTerm] = useState("")
  const [selectedSeries, setSelectedSeries] = useState<string>("all")
  const [selectedModelType, setSelectedModelType] = useState<string>("all")
  const [addingTemplate, setAddingTemplate] = useState<string | null>(null)
  const [devToken, setDevToken] = useState<string | null>(null)

  const { showCnyEstimate, exchangeRate } = useRegion()

  const formatPrice = (usdAmount: number, decimals: number = 2): string => {
    const usdStr = `$${usdAmount.toFixed(decimals)}`
    if (showCnyEstimate && exchangeRate) {
      const cnyAmount = usdAmount * exchangeRate
      return `${usdStr} (约¥${cnyAmount.toFixed(decimals)})`
    }
    return usdStr
  }

  // Fetch dev token when game changes
  useEffect(() => {
    const fetchDevToken = async () => {
      try {
        const response = await fetch(`/api/games/${gameId}/tokens`)
        if (response.ok) {
          const tokens = await response.json()
          const validToken = tokens.find((t: any) => t.is_active)
          if (validToken) {
            setDevToken(validToken.id)
          } else {
            const createResponse = await fetch(`/api/games/${gameId}/tokens`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ name: 'marketplace-token' })
            })
            if (createResponse.ok) {
              const newToken = await createResponse.json()
              setDevToken(newToken.id)
            }
          }
        }
      } catch (error) {
        console.error("Failed to fetch dev token:", error)
      }
    }
    fetchDevToken()
  }, [gameId])

  // Fetch AI model templates when token is available
  useEffect(() => {
    if (devToken) {
      fetchTemplates()
    }
  }, [devToken])

  // Fetch game endpoints
  useEffect(() => {
    fetchGameEndpoints(gameId)
  }, [gameId])

  const fetchTemplates = async () => {
    if (!devToken) {
      setLoading(false)
      return
    }
    try {
      const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'https://api.playkit.ai'
      const response = await fetch(`${apiUrl}/ai/${gameId}/models`, {
        headers: {
          'Authorization': `Bearer ${devToken}`
        }
      })
      if (response.ok) {
        const data = await response.json()
        const mappedTemplates = (data.models || [])
          .filter((m: any) => !m.is_default)
          .map((m: any) => ({
            id: m.id,
            model_name: m.name,
            corresponding_model_name: m.name,
            base_url: '',
            usd_cost_per_call: m.pricing?.usd_per_call || 0,
            input_cost_usd_per_mtok: m.pricing?.input_cost_usd_per_mtok || 0,
            output_cost_usd_per_mtok: m.pricing?.output_cost_usd_per_mtok || 0,
            billing_mode: m.pricing?.billing_mode || 'token',
            model_type: m.type,
            model_description: m.description,
            series: m.series,
            icon: m.icon,
            speed: m.speed,
            is_active: true,
          }))
        setTemplates(mappedTemplates)
      }
    } catch (error) {
      console.error("Failed to fetch templates:", error)
      toast.error(t("fetchFailed"))
    } finally {
      setLoading(false)
    }
  }

  const fetchGameEndpoints = async (gId: string) => {
    try {
      const response = await fetch(`/api/games/${gId}/endpoints`)
      if (response.ok) {
        const data = await response.json()
        const endpointModels = new Set<string>(
          data.endpoints
            .filter((e: any) => e.is_platform_model)
            .map((e: any) => e.model_name as string)
        )
        setGameEndpoints(endpointModels)
      }
    } catch (error) {
      console.error("Failed to fetch game endpoints:", error)
    }
  }

  const handleAddToGame = async (template: PlatformModelTemplate) => {
    if (isSuspended || isHosted) {
      toast.error(t("cannotAddToSuspended"))
      return
    }

    setAddingTemplate(template.id)

    try {
      const response = await fetch(`/api/games/${gameId}/endpoints`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          templateId: template.id,
        }),
      })

      if (response.ok) {
        toast.success(t("addSuccess", { model: template.model_name, game: gameName }))
        fetchGameEndpoints(gameId)
      } else {
        const error = await response.json()
        toast.error(error.error?.message || t("addFailed"))
      }
    } catch (error) {
      console.error("Failed to add model:", error)
      toast.error(t("addFailed"))
    } finally {
      setAddingTemplate(null)
    }
  }

  // Filter and search
  const filteredTemplates = templates.filter((template) => {
    const matchesSearch =
      searchTerm === "" ||
      template.model_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      template.model_description?.toLowerCase().includes(searchTerm.toLowerCase())

    const matchesSeries = selectedSeries === "all" || template.series === selectedSeries
    const matchesModelType = selectedModelType === "all" || template.model_type === selectedModelType

    return matchesSearch && matchesSeries && matchesModelType && template.is_active
  })

  const seriesList = Array.from(new Set(templates.map((t) => t.series).filter(Boolean)))

  const isModelAdded = (modelName: string) => gameEndpoints.has(modelName)

  return (
    <>
      {/* Page title */}
      <div>
        <h1 className="text-2xl font-bold text-foreground">{t("title")}</h1>
        <p className="text-muted-foreground mt-1">
          {t("subtitleWithGame", { game: gameName })}
        </p>
      </div>

      {/* Search and filter */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
          <Input
            placeholder={t("searchPlaceholder")}
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-9"
          />
        </div>

        <div className="flex gap-2">
          <Select value={selectedModelType} onValueChange={setSelectedModelType}>
            <SelectTrigger className="w-[140px]">
              <SelectValue placeholder={t("modelType")} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t("allTypes")}</SelectItem>
              <SelectItem value="text">{t("textModel")}</SelectItem>
              <SelectItem value="image">{t("imageModel")}</SelectItem>
              <SelectItem value="transcription">{t("transcriptionModel")}</SelectItem>
            </SelectContent>
          </Select>

          {seriesList.length > 0 && (
            <Select value={selectedSeries} onValueChange={setSelectedSeries}>
              <SelectTrigger className="w-[140px]">
                <SelectValue placeholder={t("series")} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t("allSeries")}</SelectItem>
                {seriesList.map((series) => (
                  <SelectItem key={series} value={series!}>
                    {series}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </div>
      </div>

      {/* Model list */}
      {loading ? (
        <div className="flex items-center justify-center h-64">
          <LoadingSpinner />
        </div>
      ) : filteredTemplates.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center h-64">
            <Bot className="h-12 w-12 text-muted-foreground/30 mb-4" />
            <p className="text-muted-foreground">{t("noModels")}</p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <AnimatePresence mode="popLayout">
            {filteredTemplates.map((template) => {
              const added = isModelAdded(template.model_name)
              return (
                <motion.div
                  key={template.id}
                  layout
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.9 }}
                  transition={{ duration: 0.2 }}
                >
                  <Card className={cn("h-full", added && "border-green-200 bg-green-50/30")}>
                    <CardHeader className="pb-3">
                      <div className="flex items-start justify-between">
                        <div className="flex items-center gap-2">
                          <ModelIcon
                            modelName={template.model_name}
                            icon={template.icon}
                            className="h-8 w-8"
                          />
                          <div className="flex-1 min-w-0">
                            <CardTitle className="text-base truncate">
                              {template.model_name}
                            </CardTitle>
                            <div className="flex items-center gap-1 mt-1">
                              {template.model_type && (
                                <Badge variant="outline" className="text-xs">
                                  {template.model_type === 'text' ? t("badgeText") : template.model_type === 'image' ? t("badgeImage") : t("badgeTranscription")}
                                </Badge>
                              )}
                              {template.series && (
                                <Badge variant="secondary" className="text-xs">
                                  {template.series}
                                </Badge>
                              )}
                              <ModelSpeedIndicator speed={template.speed} />
                            </div>
                          </div>
                        </div>
                        {added && (
                          <Badge variant="default" className="bg-green-600">
                            <Check className="h-3 w-3 mr-1" />
                            {t("added")}
                          </Badge>
                        )}
                      </div>
                    </CardHeader>

                    <CardContent className="space-y-3">
                      {template.model_description && (
                        <p className="text-sm text-muted-foreground line-clamp-2">
                          {template.model_description}
                        </p>
                      )}

                      <div className="space-y-2 text-sm">
                        <div className="flex items-center justify-between">
                          <span className="text-muted-foreground flex items-center gap-1">
                            {t("billingMode")}
                            <TooltipProvider>
                              <Tooltip>
                                <TooltipTrigger>
                                  <Info className="h-3 w-3" />
                                </TooltipTrigger>
                                <TooltipContent>
                                  <p className="text-xs">
                                    {template.billing_mode === 'token' && t("billingToken")}
                                    {template.billing_mode === 'call' && t("billingCall")}
                                    {template.billing_mode === 'hybrid' && t("billingHybrid")}
                                  </p>
                                </TooltipContent>
                              </Tooltip>
                            </TooltipProvider>
                          </span>
                          <Badge variant="outline" className="text-xs">
                            {template.billing_mode}
                          </Badge>
                        </div>

                        {template.billing_mode !== 'call' && (
                          <>
                            <div className="flex items-center justify-between text-xs">
                              <span className="text-muted-foreground">{t("input")}</span>
                              <span className="font-mono">
                                {formatPrice(template.input_cost_usd_per_mtok)}/M tokens
                              </span>
                            </div>
                            <div className="flex items-center justify-between text-xs">
                              <span className="text-muted-foreground">{t("output")}</span>
                              <span className="font-mono">
                                {formatPrice(template.output_cost_usd_per_mtok)}/M tokens
                              </span>
                            </div>
                          </>
                        )}
                      </div>

                      <Button
                        className="w-full mt-4"
                        onClick={() => handleAddToGame(template)}
                        disabled={
                          added ||
                          addingTemplate === template.id ||
                          isSuspended ||
                          isHosted
                        }
                      >
                        {addingTemplate === template.id ? (
                          <>
                            <LoadingSpinner className="mr-2 h-4 w-4" />
                            {t("adding")}
                          </>
                        ) : added ? (
                          <>
                            <Check className="mr-2 h-4 w-4" />
                            {t("addedToGame")}
                          </>
                        ) : (
                          <>
                            <Plus className="mr-2 h-4 w-4" />
                            {t("addTo", { game: gameName })}
                          </>
                        )}
                      </Button>
                    </CardContent>
                  </Card>
                </motion.div>
              )
            })}
          </AnimatePresence>
        </div>
      )}
    </>
  )
}
