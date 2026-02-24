"use client"

import { useState, useEffect } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@playkit/ui/card"
import { Badge } from "@playkit/ui/badge"
import { Button } from "@playkit/ui/button"
import { Skeleton } from "@playkit/ui/skeleton"
import { toast } from "sonner"
import { Sparkles, MessageSquare, Image, Mic, Copy, Check, ArrowRight, Code } from "lucide-react"
import { ModelIcon } from "@/components/model-icon"
import { ModelSpeedIndicator } from "@/components/model-speed-indicator"
import { cn } from "@/lib/utils"
import { usePriceFormatter } from "@/components/price-display-with-estimate-local-currency"
import { useTranslations } from "next-intl"
import type { DefaultModelMapping } from "@playkit/db/types"

const getModelTypeIcon = (type: string) => {
  switch (type) {
    case 'text':
      return MessageSquare
    case 'image':
      return Image
    case 'transcription':
      return Mic
    default:
      return MessageSquare
  }
}

export function DefaultModelsCards() {
  const t = useTranslations("dashboard.defaultModels")
  const [mappings, setMappings] = useState<DefaultModelMapping[]>([])
  const [loading, setLoading] = useState(true)
  const [copiedModel, setCopiedModel] = useState<string | null>(null)

  // 价格格式化
  const formatPrice = usePriceFormatter()

  // 检查环境变量是否允许显示默认模型
  const showDefaultModels = process.env.NEXT_PUBLIC_SHOW_DEFAULT_MODEL_ON_MARKETPLACE === 'true'

  useEffect(() => {
    if (showDefaultModels) {
      fetchDefaultModels()
    } else {
      setLoading(false)
    }
  }, [showDefaultModels])

  const fetchDefaultModels = async () => {
    try {
      setLoading(true)
      const adminUrl = process.env.NEXT_PUBLIC_ADMIN_URL || 'https://admin.playkit.ai'
      const response = await fetch(`${adminUrl}/api/admin/default-models`)
      if (response.ok) {
        const data = await response.json()
        setMappings(data)
      } else {
        toast.error(t('fetchFailed'))
      }
    } catch (error) {
      console.error('Failed to fetch default models:', error)
      toast.error(t('fetchFailed'))
    } finally {
      setLoading(false)
    }
  }

  const handleCopyModelName = async (modelName: string) => {
    try {
      await navigator.clipboard.writeText(modelName)
      setCopiedModel(modelName)
      toast.success(t('modelNameCopied'))
      setTimeout(() => setCopiedModel(null), 2000)
    } catch (error) {
      toast.error(t('copyFailed'))
    }
  }

  // 如果环境变量禁用，不显示任何内容
  if (!showDefaultModels) {
    return null
  }

  if (loading) {
    return (
      <div className="mb-8">
        <div className="flex items-center gap-2 mb-4">
          <Sparkles className="h-5 w-5 text-yellow-500" />
          <h2 className="text-2xl font-bold">{t('title')}</h2>
        </div>
        <p className="text-muted-foreground mb-6">
          {t('loadingDescription')}
        </p>
        <div className="grid md:grid-cols-3 gap-4">
          {[1, 2, 3].map((i) => (
            <Card key={i} className="relative overflow-hidden">
              <CardHeader>
                <Skeleton className="h-6 w-32 mb-2" />
                <Skeleton className="h-4 w-full" />
              </CardHeader>
              <CardContent>
                <Skeleton className="h-20 w-full" />
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    )
  }

  if (mappings.length === 0) {
    return null
  }

  // 按模型类型排序：text, image, transcription
  const sortedMappings = [...mappings].sort((a, b) => {
    const order = { 'text': 0, 'image': 1, 'transcription': 2 }
    const typeA = a.template.model_type as keyof typeof order || 'text'
    const typeB = b.template.model_type as keyof typeof order || 'text'
    return order[typeA] - order[typeB]
  })

  return (
    <div className="mb-8">
      <div className="flex items-center gap-2 mb-4">
        <Sparkles className="h-5 w-5 text-yellow-500" />
        <h2 className="text-2xl font-bold">{t('title')}</h2>
        <Badge variant="secondary" className="ml-2">{t('quickStart')}</Badge>
      </div>
      <p className="text-muted-foreground mb-6">
        {t('description', { count: mappings.length })}
      </p>

      <div className="grid md:grid-cols-3 gap-4">
        {sortedMappings.map((mapping) => {
          const TypeIcon = getModelTypeIcon(mapping.template.model_type || 'text')
          const isCopied = copiedModel === mapping.virtualName
          const modelType = mapping.template.model_type || 'text'

          return (
            <Card
              key={mapping.rerouteId}
              className={cn(
                "relative overflow-hidden transition-all hover:shadow-lg border-2",
                "hover:border-primary/50"
              )}
            >
              {/* 顶部装饰条 */}
              <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-yellow-400 via-orange-400 to-yellow-400" />

              <CardHeader className="pb-3">
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-2">
                    <div className="p-2 rounded-lg bg-primary/10">
                      <TypeIcon className="h-5 w-5 text-primary" />
                    </div>
                    <div>
                      <CardTitle className="text-lg">{t(`modelTypes.${modelType}`)}</CardTitle>
                      <div className="flex items-center gap-2 mt-1">
                        <Badge variant="outline" className="text-xs bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-400 border-yellow-300">
                          <Sparkles className="h-3 w-3 mr-1" />
                          {t('default')}
                        </Badge>
                        <ModelSpeedIndicator speed={mapping.template.speed} />
                      </div>
                    </div>
                  </div>
                  <ModelIcon
                    provider={mapping.template.provider}
                    iconUrl={mapping.template.icon}
                    className="h-8 w-8"
                  />
                </div>
                <CardDescription className="mt-2">
                  {t(`modelDescriptions.${modelType}`)}
                </CardDescription>
              </CardHeader>

              <CardContent className="space-y-4">
                {/* SDK虚拟名称 */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-muted-foreground flex items-center gap-1">
                      <Code className="h-3 w-3" />
                      {t('sdkVirtualName')}
                    </span>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-6 px-2"
                      onClick={() => handleCopyModelName(mapping.virtualName)}
                    >
                      {isCopied ? (
                        <>
                          <Check className="h-3 w-3 mr-1" />
                          {t('copied')}
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3 mr-1" />
                          {t('copy')}
                        </>
                      )}
                    </Button>
                  </div>
                  <code className="block w-full px-3 py-2 bg-muted rounded-md text-sm font-mono font-semibold">
                    {mapping.virtualName}
                  </code>
                </div>

                {/* 当前映射 */}
                <div className="space-y-1">
                  <span className="text-xs text-muted-foreground">{t('currentUsing')}</span>
                  <div className="flex items-center gap-2 text-sm">
                    <ArrowRight className="h-3 w-3 text-muted-foreground" />
                    <span className="font-medium">{mapping.template.corresponding_model_name}</span>
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {t('template')}: {mapping.templateName}
                  </div>
                </div>

                {/* 计费信息 */}
                <div className="pt-3 border-t space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-muted-foreground">{t('billingMode')}</span>
                    <Badge variant="secondary" className="text-xs">
                      {mapping.template.billing_mode === 'token' ? t('tokenBilling') :
                       mapping.template.billing_mode === 'call' ? t('callBilling') : t('hybridBilling')}
                    </Badge>
                  </div>
                  {mapping.template.billing_mode === 'token' && (
                    <>
                      <div className="text-xs text-muted-foreground">
                        {t('input')}: {formatPrice(Number(mapping.template.input_cost_usd_per_mtok || 0), 4)}{t('perMTokens')}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {t('output')}: {formatPrice(Number(mapping.template.output_cost_usd_per_mtok || 0), 4)}{t('perMTokens')}
                      </div>
                    </>
                  )}
                  {mapping.template.billing_mode === 'call' && (
                    <div className="text-xs text-muted-foreground">
                      {t('perCall')}: {formatPrice(Number(mapping.template.usd_cost_per_call || 0), 4)}
                    </div>
                  )}
                  {mapping.template.billing_mode === 'hybrid' && (
                    <>
                      <div className="text-xs text-muted-foreground">
                        {t('perCall')}: {formatPrice(Number(mapping.template.usd_cost_per_call || 0), 4)}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {t('input')}: {formatPrice(Number(mapping.template.input_cost_usd_per_mtok || 0), 4)}{t('perMTokens')}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {t('output')}: {formatPrice(Number(mapping.template.output_cost_usd_per_mtok || 0), 4)}{t('perMTokens')}
                      </div>
                    </>
                  )}
                </div>
              </CardContent>
            </Card>
          )
        })}
      </div>

    
    </div>
  )
}
