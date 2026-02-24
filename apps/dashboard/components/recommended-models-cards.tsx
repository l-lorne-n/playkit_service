"use client"

import { useState, useEffect } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@playkit/ui/card"
import { Badge } from "@playkit/ui/badge"
import { Button } from "@playkit/ui/button"
import { Skeleton } from "@playkit/ui/skeleton"
import { toast } from "sonner"
import { Sparkles, MessageSquare, Image, Mic, Copy, Check, ArrowRight } from "lucide-react"
import { ModelIcon } from "@/components/model-icon"
import { ModelSpeedIndicator } from "@/components/model-speed-indicator"
import { cn } from "@/lib/utils"
import { usePriceFormatter } from "@/components/price-display-with-estimate-local-currency"

interface RecommendedModel {
  id: string
  model_name: string
  corresponding_model_name: string
  provider: string
  model_type: 'text' | 'image' | 'transcription'
  model_description?: string
  series?: string
  icon?: string | null
  speed?: number
  cny_cost_per_call: number
  billing_mode: 'token' | 'call' | 'hybrid'
  input_cost_cny_per_mtok: number
  output_cost_cny_per_mtok: number
}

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

const getModelTypeLabel = (type: string) => {
  switch (type) {
    case 'text':
      return '文本对话'
    case 'image':
      return '图像生成'
    case 'transcription':
      return '语音转录'
    default:
      return '未知类型'
  }
}

const getModelTypeDescription = (type: string) => {
  switch (type) {
    case 'text':
      return '适用于聊天、问答、文本生成等场景'
    case 'image':
      return '适用于图像生成、图片创作等场景'
    case 'transcription':
      return '适用于语音识别、音频转文字等场景'
    default:
      return ''
  }
}

export function RecommendedModelsCards() {
  const [models, setModels] = useState<RecommendedModel[]>([])
  const [loading, setLoading] = useState(true)
  const [copiedModel, setCopiedModel] = useState<string | null>(null)

  // 价格格式化
  const formatPrice = usePriceFormatter()

  useEffect(() => {
    fetchRecommendedModels()
  }, [])

  const fetchRecommendedModels = async () => {
    try {
      setLoading(true)
      const adminUrl = process.env.NEXT_PUBLIC_ADMIN_URL || 'https://admin.playkit.ai'
      const response = await fetch(`${adminUrl}/api/admin/platform-models?recommended=true`)
      if (response.ok) {
        const data = await response.json()
        setModels(data)
      } else {
        toast.error('获取推荐模型失败')
      }
    } catch (error) {
      console.error('Failed to fetch recommended models:', error)
      toast.error('获取推荐模型失败')
    } finally {
      setLoading(false)
    }
  }

  const handleCopyModelName = async (modelName: string) => {
    try {
      await navigator.clipboard.writeText(modelName)
      setCopiedModel(modelName)
      toast.success('模型名称已复制')
      setTimeout(() => setCopiedModel(null), 2000)
    } catch (error) {
      toast.error('复制失败')
    }
  }

  if (loading) {
    return (
      <div className="mb-8">
        <div className="flex items-center gap-2 mb-4">
          <Sparkles className="h-5 w-5 text-yellow-500" />
          <h2 className="text-2xl font-bold">推荐模型</h2>
        </div>
        <p className="text-muted-foreground mb-6">
          我们为您精选了三个推荐模型，涵盖文本、图像、语音三大场景，开箱即用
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

  if (models.length === 0) {
    return null
  }

  // 按模型类型排序：text, image, transcription
  const sortedModels = [...models].sort((a, b) => {
    const order = { 'text': 0, 'image': 1, 'transcription': 2 }
    return order[a.model_type] - order[b.model_type]
  })

  return (
    <div className="mb-8">
      <div className="flex items-center gap-2 mb-4">
        <Sparkles className="h-5 w-5 text-yellow-500" />
        <h2 className="text-2xl font-bold">推荐模型</h2>
        <Badge variant="secondary" className="ml-2">快速开始</Badge>
      </div>
      <p className="text-muted-foreground mb-6">
        我们为您精选了{models.length}个推荐模型，涵盖文本、图像、语音三大场景，开箱即用。底层模型由平台动态优化，确保最佳性能。
      </p>

      <div className="grid md:grid-cols-3 gap-4">
        {sortedModels.map((model) => {
          const TypeIcon = getModelTypeIcon(model.model_type)
          const isCopied = copiedModel === model.model_name

          return (
            <Card
              key={model.id}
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
                      <CardTitle className="text-lg">{getModelTypeLabel(model.model_type)}</CardTitle>
                      <div className="flex items-center gap-2 mt-1">
                        <Badge variant="outline" className="text-xs">
                          <Sparkles className="h-3 w-3 mr-1" />
                          推荐
                        </Badge>
                        <ModelSpeedIndicator speed={model.speed} />
                      </div>
                    </div>
                  </div>
                  <ModelIcon
                    provider={model.provider}
                    iconUrl={model.icon}
                    className="h-8 w-8"
                  />
                </div>
                <CardDescription className="mt-2">
                  {getModelTypeDescription(model.model_type)}
                </CardDescription>
              </CardHeader>

              <CardContent className="space-y-4">
                {/* 虚拟模型名称 */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-muted-foreground">虚拟模型名称</span>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-6 px-2"
                      onClick={() => handleCopyModelName(model.model_name)}
                    >
                      {isCopied ? (
                        <>
                          <Check className="h-3 w-3 mr-1" />
                          已复制
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3 mr-1" />
                          复制
                        </>
                      )}
                    </Button>
                  </div>
                  <code className="block w-full px-3 py-2 bg-muted rounded-md text-sm font-mono">
                    {model.model_name}
                  </code>
                </div>

                {/* 当前映射模型 */}
                <div className="space-y-1">
                  <span className="text-xs text-muted-foreground">当前映射到</span>
                  <div className="flex items-center gap-2 text-sm">
                    <ArrowRight className="h-3 w-3 text-muted-foreground" />
                    <span className="font-medium">{model.corresponding_model_name}</span>
                  </div>
                </div>

                {/* 计费信息 */}
                <div className="pt-3 border-t space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-muted-foreground">计费模式</span>
                    <Badge variant="secondary" className="text-xs">
                      {model.billing_mode === 'token' ? 'Token计费' :
                       model.billing_mode === 'call' ? '调用计费' : '混合计费'}
                    </Badge>
                  </div>
                  {model.billing_mode === 'token' && (
                    <>
                      <div className="text-xs text-muted-foreground">
                        输入: {formatPrice(Number(model.input_cost_cny_per_mtok || 0), 4, 'CNY')}/M tokens
                      </div>
                      <div className="text-xs text-muted-foreground">
                        输出: {formatPrice(Number(model.output_cost_cny_per_mtok || 0), 4, 'CNY')}/M tokens
                      </div>
                    </>
                  )}
                  {model.billing_mode === 'call' && (
                    <div className="text-xs text-muted-foreground">
                      每次调用: {formatPrice(Number(model.cny_cost_per_call || 0), 4, 'CNY')}
                    </div>
                  )}
                  {model.billing_mode === 'hybrid' && (
                    <>
                      <div className="text-xs text-muted-foreground">
                        每次调用: {formatPrice(Number(model.cny_cost_per_call || 0), 4, 'CNY')}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        输入: {formatPrice(Number(model.input_cost_cny_per_mtok || 0), 4, 'CNY')}/M tokens
                      </div>
                      <div className="text-xs text-muted-foreground">
                        输出: {formatPrice(Number(model.output_cost_cny_per_mtok || 0), 4, 'CNY')}/M tokens
                      </div>
                    </>
                  )}
                </div>
              </CardContent>
            </Card>
          )
        })}
      </div>

      <div className="mt-4 p-4 bg-blue-50 dark:bg-blue-950/20 rounded-lg border border-blue-200 dark:border-blue-800">
        <p className="text-sm text-blue-900 dark:text-blue-100">
          <strong>提示：</strong> 推荐模型的底层实际模型由平台管理员统一管理和优化，您无需关心具体实现。
          当平台升级模型时，您的应用将自动使用最新版本，无需修改代码。
        </p>
      </div>
    </div>
  )
}
