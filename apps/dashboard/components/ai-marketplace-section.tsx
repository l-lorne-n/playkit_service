"use client"

import { useState, useEffect } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@playkit/ui"
import { Button } from "@playkit/ui"
import { Badge } from "@playkit/ui"
import { Input } from "@playkit/ui"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@playkit/ui"
import { SkeletonCardGrid } from "@playkit/ui"
import { LoadingState } from "@playkit/ui"
import { ModelIcon } from "@/components/shared/model-icon"
import { ModelDetailSidebar } from "@/components/model-detail-sidebar"
import { ModelSpeedIndicator } from "@/components/model-speed-indicator"
import { toast } from "sonner"
import { motion, AnimatePresence } from "framer-motion"
import {
  Bot,
  Search,
  FlaskConical,
  Copy,
  Check,
  Sparkles,
  Lock,
  Unlock,
  Loader2,
  ExternalLink,
} from "lucide-react"
import { RequestModelDialog } from "@/components/request-model-dialog"
import { useTranslations, useLocale } from "next-intl"
import { SectionHeader } from "@playkit/ui"
import { getLocalizedText } from "@/lib/i18n-utils"
import { cn } from "@playkit/ui"
import type { PlatformModelTemplate, DefaultModelMapping } from "@playkit/db"
import { usePriceFormatter } from "@/components/price-display-with-estimate-local-currency"

interface AIMarketplaceSectionProps {
  selectedGameId: string | null
  games: { id: string; name: string; is_suspended: boolean; is_hosted: boolean; title_id?: string | null }[]
  onTestModel?: (modelName: string, modelType: string) => void
  modelTypeFilter?: string
}

// Model unlock status from API
interface ModelUnlockStatus {
  groupId: string
  modelName: string
  requiresUnlock: boolean
  isUnlocked: boolean
  unlockPriceUsd: number | null
  walletCreditUsd: number | null
}

export function AIMarketplaceSection({ selectedGameId, games, onTestModel, modelTypeFilter }: AIMarketplaceSectionProps) {
  const t = useTranslations("dashboard.ai")
  const tDefaultModels = useTranslations("dashboard.defaultModels")
  const locale = useLocale()
  const [templates, setTemplates] = useState<PlatformModelTemplate[]>([])
  const [loading, setLoading] = useState(true)
  const [searchTerm, setSearchTerm] = useState("")
  const [selectedSeries, setSelectedSeries] = useState<string>("all")
  const [selectedModelType, setSelectedModelType] = useState<string>(modelTypeFilter || "all")
  const [copiedModel, setCopiedModel] = useState<string | null>(null)
  const [selectedTemplate, setSelectedTemplate] = useState<PlatformModelTemplate | null>(null)
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [requestModelDialogOpen, setRequestModelDialogOpen] = useState(false)
  const [defaultModelMappings, setDefaultModelMappings] = useState<DefaultModelMapping[]>([])
  const [devToken, setDevToken] = useState<string | null>(null)
  const [unlockStatuses, setUnlockStatuses] = useState<Map<string, ModelUnlockStatus>>(new Map())
  const [purchasingModel, setPurchasingModel] = useState<string | null>(null)
  const [modelMetrics, setModelMetrics] = useState<Record<string, {
    status: string
    latencyP50: number | null
    latencyP95: number | null
    ttftP50: number | null
    ttftP95: number | null
    tokensPerSecP50: number | null
    errorRate: number | null
  }>>({})

  // Fetch model health metrics from PlayStatus
  useEffect(() => {
    const statusUrl = process.env.NEXT_PUBLIC_PLAYSTATUS_URL
    if (!statusUrl) return

    const fetchMetrics = async () => {
      try {
        const res = await fetch(`${statusUrl}/api/public/models/status`)
        if (res.ok) {
          setModelMetrics(await res.json())
        }
      } catch {
        // PlayStatus unavailable — silently ignore
      }
    }

    fetchMetrics()
    const interval = setInterval(fetchMetrics, 30000) // Refresh every 30s
    return () => clearInterval(interval)
  }, [])

  // 默认模型通过 badge 在列表中标记
  const showDefaultModelsSection = false

  // Get titleId from the selected game
  const selectedGame = games.find(g => g.id === selectedGameId)
  const titleId = selectedGame?.title_id

  // 使用统一价格格式化
  const formatPrice = usePriceFormatter()

  const copyModelName = (modelName: string) => {
    navigator.clipboard.writeText(modelName)
    setCopiedModel(modelName)
    toast.success(t("modelCopied"))
    setTimeout(() => setCopiedModel(null), 2000)
  }

  // 获取 dev token when game is selected
  useEffect(() => {
    const fetchDevToken = async () => {
      if (!selectedGameId) {
        setDevToken(null)
        return
      }
      try {
        const response = await fetch(`/api/games/${selectedGameId}/tokens`)
        if (response.ok) {
          const tokens = await response.json()
          const validToken = tokens.find((t: any) => t.is_active)
          if (validToken) {
            setDevToken(validToken.id)
          } else {
            // Create a new token if none exists
            const createResponse = await fetch(`/api/games/${selectedGameId}/tokens`, {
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
  }, [selectedGameId])

  // 获取AI模型模板和默认模型映射
  useEffect(() => {
    if (selectedGameId && devToken) {
      fetchTemplates()
    }
    // 当不显示独立默认模型区块时，获取默认模型映射用于标记
    if (!showDefaultModelsSection) {
      fetchDefaultModelMappings()
    }
  }, [selectedGameId, devToken, showDefaultModelsSection])

  // Fetch model unlock statuses when titleId is available
  useEffect(() => {
    if (!titleId) {
      setUnlockStatuses(new Map())
      return
    }

    const fetchUnlockStatuses = async () => {
      try {
        const response = await fetch(`/api/titles/${titleId}/model-unlocks`)
        if (response.ok) {
          const data = await response.json()
          const statusMap = new Map<string, ModelUnlockStatus>()
          for (const model of data.models || []) {
            statusMap.set(model.modelName, {
              groupId: model.groupId,
              modelName: model.modelName,
              requiresUnlock: model.requiresUnlock,
              isUnlocked: model.isUnlocked,
              unlockPriceUsd: model.unlockPriceUsd,
              walletCreditUsd: model.walletCreditUsd,
            })
          }
          setUnlockStatuses(statusMap)
        }
      } catch (error) {
        console.error('Failed to fetch unlock statuses:', error)
      }
    }

    fetchUnlockStatuses()
  }, [titleId])

  // 获取默认模型映射
  const fetchDefaultModelMappings = async () => {
    try {
      const response = await fetch('/api/models/default')
      if (response.ok) {
        const data = await response.json()
        setDefaultModelMappings(data)
      }
    } catch (error) {
      console.error('Failed to fetch default model mappings:', error)
    }
  }

  // 检查模型是否是默认模型
  const isDefaultModel = (modelName: string) => {
    return defaultModelMappings.some(mapping => mapping.template.model_name === modelName)
  }

  // 获取模型的默认模型虚拟名称
  const getDefaultModelVirtualName = (modelName: string) => {
    const mapping = defaultModelMappings.find(m => m.template.model_name === modelName)
    return mapping?.virtualName
  }

  const fetchTemplates = async () => {
    if (!selectedGameId || !devToken) {
      setLoading(false)
      return
    }
    try {
      const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'https://api.playkit.ai'
      const response = await fetch(`${apiUrl}/ai/${selectedGameId}/models`, {
        headers: {
          'Authorization': `Bearer ${devToken}`
        }
      })
      if (response.ok) {
        const data = await response.json()
        // Map the response to match PlatformModelTemplate structure
        const mappedTemplates = (data.models || [])
          .filter((m: any) => !m.is_default) // Exclude virtual default models
          .map((m: any) => ({
            id: m.id,
            model_name: m.name,
            model_description: m.description,
            provider: '',
            model_type: m.type,
            series: m.series,
            icon: m.icon,
            speed: m.speed,
            usd_cost_per_call: m.pricing?.usd_per_call || 0,
            input_cost_usd_per_mtok: m.pricing?.input_cost_usd_per_mtok || 0,
            output_cost_usd_per_mtok: m.pricing?.output_cost_usd_per_mtok || 0,
            billing_enabled: m.pricing?.billing_enabled,
            billing_mode: m.pricing?.billing_mode,
            is_recommended: m.is_recommended,
            is_active: true,
            model_status: m.status,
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

  // 筛选和搜索
  const filteredTemplates = templates.filter((template) => {
    const localizedDescription = getLocalizedText(template.model_description, locale)
    const matchesSearch =
      searchTerm === "" ||
      template.model_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      localizedDescription.toLowerCase().includes(searchTerm.toLowerCase())

    const matchesSeries = selectedSeries === "all" || template.series === selectedSeries
    const matchesModelType = selectedModelType === "all" || template.model_type === selectedModelType

    return matchesSearch && matchesSeries && matchesModelType && template.is_active
  })

  // 当不显示独立默认模型区块时，将默认模型排在前面
  const sortedTemplates = !showDefaultModelsSection
    ? [...filteredTemplates].sort((a, b) => {
        const aIsDefault = isDefaultModel(a.model_name)
        const bIsDefault = isDefaultModel(b.model_name)
        if (aIsDefault && !bIsDefault) return -1
        if (!aIsDefault && bIsDefault) return 1
        return 0
      })
    : filteredTemplates

  // 获取唯一的系列列表
  const seriesList = Array.from(new Set(templates.map((t) => t.series).filter(Boolean)))

  // 获取计费模式显示
  const getBillingInfo = (template: PlatformModelTemplate) => {
    let billingMode = t("hybridBilling")

    if (template.billing_mode) {
      switch (template.billing_mode) {
        case "token":
          if (Number(template.input_cost_usd_per_mtok || 0) <= 0 && Number(template.output_cost_usd_per_mtok || 0) > 0) {
            billingMode = t("tokenBillingFreeInput")
          } else if (Number(template.output_cost_usd_per_mtok || 0) <= 0) {
            billingMode = t("tokenBillingFreeOutput")
          } else {
            billingMode = t("tokenBilling")
          }
          break
        case "call":
          billingMode = t("perCallBilling")
          break
        case "hybrid":
          if (Number(template.usd_cost_per_call || 0) <= 0) {
            billingMode = t("hybridBillingFreeCall")
          } else {
            billingMode = t("hybridBilling")
          }
          break
        default:
          billingMode = t("hybridBilling")
      }
    }

    return billingMode
  }

  const handleTestModel = (template: PlatformModelTemplate) => {
    if (!selectedGameId) {
      toast.error(t("selectGameFirst"))
      return
    }
    onTestModel?.(template.model_name, template.model_type || 'text')
  }

  const handleCardClick = (template: PlatformModelTemplate) => {
    setSelectedTemplate(template)
    setSidebarOpen(true)
  }

  // Handle model unlock purchase
  const handleUnlockPurchase = async (modelName: string, e?: React.MouseEvent) => {
    e?.stopPropagation()
    
    if (!titleId) {
      toast.error("Title not found")
      return
    }

    const unlockStatus = unlockStatuses.get(modelName)
    if (!unlockStatus?.groupId) {
      toast.error("Model group not found")
      return
    }

    setPurchasingModel(modelName)
    try {
      const response = await fetch(`/api/models/${unlockStatus.groupId}/unlock`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ titleId }),
      })

      if (response.ok) {
        const data = await response.json()
        if (data.checkoutUrl) {
          window.location.href = data.checkoutUrl
        } else {
          toast.error("Failed to create checkout session")
        }
      } else {
        const error = await response.json()
        toast.error(error.error || "Failed to initiate purchase")
      }
    } catch (error) {
      console.error("Purchase error:", error)
      toast.error("Failed to initiate purchase")
    } finally {
      setPurchasingModel(null)
    }
  }

  // Get unlock info for a model
  const getUnlockInfo = (modelName: string) => {
    return unlockStatuses.get(modelName)
  }

  return (
    <div className="space-y-6">
      {/* 页面标题 */}
      <div className="flex items-start justify-between">
        <SectionHeader title={t("title")} subtitle={t("subtitle")} />
        <Button
          variant="outline"
          onClick={() => setRequestModelDialogOpen(true)}
          className="flex items-center gap-2"
        >
          <Sparkles className="h-4 w-4" />
          {t("requestModel.requestNewModel")}
        </Button>
      </div>

      {/* 默认模型已通过 badge 在列表中标记，不再单独展示 */}

      {/* 搜索和筛选 */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
          <Input
            placeholder={t("searchModels")}
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-9"
          />
        </div>

        <div className="flex gap-2">
          {!modelTypeFilter && (
            <Select value={selectedModelType} onValueChange={setSelectedModelType}>
              <SelectTrigger className="w-[140px]">
                <SelectValue placeholder={t("modelType")} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t("allTypes")}</SelectItem>
                <SelectItem value="text">{t("textModel")}</SelectItem>
                <SelectItem value="image">{t("imageModel")}</SelectItem>
              </SelectContent>
            </Select>
          )}

          {seriesList.length > 0 && (
            <Select value={selectedSeries} onValueChange={setSelectedSeries}>
              <SelectTrigger className="w-[140px]">
                <SelectValue placeholder={t("allSeries")} />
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

      {/* 模型列表 */}
      {loading ? (
        <LoadingState loading={loading}>
          <SkeletonCardGrid count={6} columns="md:grid-cols-2 lg:grid-cols-3" />
        </LoadingState>
      ) : sortedTemplates.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center h-64">
            <Bot className="h-12 w-12 text-gray-300 mb-4" />
            <p className="text-gray-500">{t("noModels")}</p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <AnimatePresence mode="popLayout">
            {sortedTemplates.map((template) => {
              const isDefault = !showDefaultModelsSection && isDefaultModel(template.model_name)
              const virtualName = isDefault ? getDefaultModelVirtualName(template.model_name) : null
              const unlockInfo = getUnlockInfo(template.model_name)
              const isLocked = unlockInfo?.requiresUnlock && !unlockInfo?.isUnlocked

              return (
              <motion.div
                key={template.id}
                layout
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.9 }}
                transition={{ duration: 0.2 }}
              >
                <Card
                  className={cn(
                    "h-full flex flex-col cursor-pointer hover:shadow-lg transition-shadow relative overflow-hidden",
                    isDefault && "border-2 hover:border-primary/50",
                    isLocked && "border-amber-500/50 bg-amber-50/30 dark:bg-amber-950/20"
                  )}
                  onClick={() => handleCardClick(template)}
                >
                  {/* 默认模型渐变色带 + shimmer 效果 */}
                  {isDefault && (
                    <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-yellow-400 via-orange-400 to-yellow-400 overflow-hidden">
                      <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/40 to-transparent animate-shimmer" />
                    </div>
                  )}
                  {/* 锁定状态渐变色带 */}
                  {isLocked && (
                    <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-amber-400 via-orange-500 to-amber-400" />
                  )}
                  {/* 锁定标识 - 左上角 */}
                  {isLocked && (
                    <div className="absolute top-2 left-2 z-10">
                      <Badge className="text-xs bg-amber-500 hover:bg-amber-600 text-white border-0">
                        <Lock className="h-3 w-3 mr-1" />
                        ${unlockInfo?.unlockPriceUsd?.toFixed(2)}
                      </Badge>
                    </div>
                  )}
                  {/* 模型类型徽章 - 右上角 */}
                  {template.model_type && (
                    <div className="absolute top-2 right-2 z-10">
                      <Badge
                        variant="outline"
                        className={cn(
                          "text-xs",
                          isDefault ? "bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-400 border-yellow-300" : ""
                        )}
                      >
                        {isDefault && <Sparkles className="h-3 w-3 mr-1 inline" />}
                        {isDefault ? `${tDefaultModels('default')} ` : ''}{template.model_type === 'text' ? t("text") : template.model_type === 'image' ? t("image") : template.model_type}
                      </Badge>
                    </div>
                  )}
                  <CardHeader className="pb-3">
                    <div className="flex items-start gap-2">
                      <ModelIcon
                        modelName={template.model_name}
                        icon={template.icon}
                        className="h-8 w-8"
                      />
                      <div className="flex-1 min-w-0 pr-12">
                        <div className="flex items-center gap-1">
                          <CardTitle className="text-base truncate">
                            {template.model_name}
                          </CardTitle>
                          <button
                            onClick={(e) => {
                              e.stopPropagation()
                              copyModelName(template.model_name)
                            }}
                            className="flex-shrink-0 p-1 hover:bg-gray-100 rounded transition-colors"
                            title="复制模型名称"
                          >
                            {copiedModel === template.model_name ? (
                              <Check className="h-3.5 w-3.5 text-green-500" />
                            ) : (
                              <Copy className="h-3.5 w-3.5 text-gray-400 hover:text-gray-600" />
                            )}
                          </button>
                        </div>
                        <div className="flex items-center gap-1 mt-1 flex-wrap">
                          <ModelSpeedIndicator speed={template.speed} />
                        </div>
                        {/* 显示SDK虚拟名称 */}
                        {isDefault && virtualName && (
                          <div className="mt-1 text-xs text-muted-foreground">
                            SDK: <code className="bg-muted px-1 rounded font-mono">{virtualName}</code>
                          </div>
                        )}
                      </div>
                    </div>
                  </CardHeader>

                  <CardContent className="flex-1 flex flex-col">
                    {getLocalizedText(template.model_description, locale) && (
                      <p className="text-sm text-gray-600 line-clamp-2 mb-3">
                        {getLocalizedText(template.model_description, locale)}
                      </p>
                    )}

                    <div className="space-y-2 text-sm flex-1">
                      <div className="flex items-center justify-between">
                        <span className="text-gray-600">{t("billingMode")}</span>
                        <Badge variant="outline" className="text-xs">
                          {getBillingInfo(template)}
                        </Badge>
                      </div>

                      {template.billing_mode !== 'token' && (
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-gray-600">{t("perCallCost")}</span>
                          <div className="text-right">
                            <div className="font-mono">
                              {formatPrice(Number(template.usd_cost_per_call || 0), 4)}/call
                            </div>
                          </div>
                        </div>
                      )}

                      {template.billing_mode !== 'call' && (
                        <>
                          <div className="flex items-center justify-between text-xs">
                            <span className="text-gray-600">{t("inputTokenCost")}</span>
                            <div className="text-right">
                              <div className="font-mono">
                                {formatPrice(Number(template.input_cost_usd_per_mtok || 0), 4)}/M
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center justify-between text-xs">
                            <span className="text-gray-600">{t("outputTokenCost")}</span>
                            <div className="text-right">
                              <div className="font-mono">
                                {formatPrice(Number(template.output_cost_usd_per_mtok || 0), 4)}/M
                              </div>
                            </div>
                          </div>
                        </>
                      )}
                    </div>

                    {/* Action Buttons */}
                    {isLocked ? (
                      <Button
                        className="w-full mt-4 bg-amber-500 hover:bg-amber-600 text-white"
                        onClick={(e) => handleUnlockPurchase(template.model_name, e)}
                        disabled={purchasingModel === template.model_name}
                      >
                        {purchasingModel === template.model_name ? (
                          <>
                            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                            处理中...
                          </>
                        ) : (
                          <>
                            <Unlock className="mr-2 h-4 w-4" />
                            解锁 (${unlockInfo?.unlockPriceUsd?.toFixed(2)})
                          </>
                        )}
                      </Button>
                    ) : (
                      <Button
                        variant="outline"
                        className="w-full mt-4"
                        onClick={(e) => {
                          e.stopPropagation()
                          handleTestModel(template)
                        }}
                        disabled={!selectedGameId}
                      >
                        <FlaskConical className="mr-2 h-4 w-4" />
                        {t("testModel")}
                      </Button>
                    )}
                  </CardContent>
                </Card>
              </motion.div>
              )
            })}
          </AnimatePresence>
        </div>
      )}

      {/* Model Detail Sidebar */}
      <ModelDetailSidebar
        open={sidebarOpen}
        onOpenChange={setSidebarOpen}
        template={selectedTemplate}
        onTestModel={onTestModel}
        selectedGameId={selectedGameId}
        unlockInfo={selectedTemplate ? getUnlockInfo(selectedTemplate.model_name) : undefined}
        onUnlockPurchase={handleUnlockPurchase}
        purchasingModel={purchasingModel}
        metrics={selectedTemplate ? modelMetrics[selectedTemplate.model_name] : undefined}
      />

      {/* Request Model Dialog */}
      <RequestModelDialog
        open={requestModelDialogOpen}
        onOpenChange={setRequestModelDialogOpen}
      />
    </div>
  )
}
