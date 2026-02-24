"use client"

import { useState, useEffect } from "react"
import { Badge } from "@playkit/ui/badge"
import { Card, CardContent, CardHeader, CardTitle } from "@playkit/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@playkit/ui/table"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@playkit/ui/tooltip"
import { CheckCircle, DollarSign, Info, PencilLine, Ear, Image as ImageIcon, Box } from "lucide-react"
import { SkeletonRows } from "@playkit/ui/skeleton"
import { LoadingState } from "@playkit/ui/loading-state"
import { CopyButton } from "@/components/copy-button"
import { ModelIcon } from "@/components/model-icon"
import { usePriceFormatter } from "@/components/price-display-with-estimate-local-currency"

interface PlatformTemplate {
  id: string
  model_name: string
  corresponding_model_name: string
  provider: string
  model_type: "text" | "image" | "transcription" | "3d"
  billing_mode: "token" | "call" | "hybrid"
  billing_enabled: boolean
  input_cost_usd_per_mtok: number
  output_cost_usd_per_mtok: number
  usd_cost_per_call: number
  is_active: boolean
  icon?: string | null
}

interface AvailableModelsListProps {
  gameId?: string
}

export function AvailableModelsList({ gameId }: AvailableModelsListProps) {
  const [templates, setTemplates] = useState<PlatformTemplate[]>([])
  const [loading, setLoading] = useState(true)
  const [devToken, setDevToken] = useState<string | null>(null)

  // 价格格式化
  const formatPrice = usePriceFormatter()

  // Fetch dev token when gameId is available
  useEffect(() => {
    const fetchDevToken = async () => {
      if (!gameId) return
      try {
        const response = await fetch(`/api/games/${gameId}/tokens`)
        if (response.ok) {
          const tokens = await response.json()
          const validToken = tokens.find((t: any) => t.is_active)
          if (validToken) {
            setDevToken(validToken.id)
          } else {
            // Create a new token if none exists
            const createResponse = await fetch(`/api/games/${gameId}/tokens`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ name: 'models-list-token' })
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

  // Fetch models when gameId and token are available
  useEffect(() => {
    if (gameId && devToken) {
      fetchTemplates()
    }
  }, [gameId, devToken])

  const fetchTemplates = async () => {
    if (!gameId || !devToken) {
      setLoading(false)
      return
    }
    try {
      setLoading(true)
      const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'https://api.playkit.ai'
      const response = await fetch(`${apiUrl}/ai/${gameId}/models`, {
        headers: {
          'Authorization': `Bearer ${devToken}`
        }
      })
      if (response.ok) {
        const data = await response.json()
        // Map the response to match PlatformTemplate structure
        const mappedTemplates = (data.models || [])
          .filter((m: any) => !m.is_default)
          .map((m: any) => ({
            id: m.id,
            model_name: m.name,
            corresponding_model_name: m.name, // Not exposed in public API
            provider: m.provider || 'unknown',
            model_type: m.type,
            billing_mode: m.pricing?.billing_mode || 'token',
            billing_enabled: m.pricing?.billing_enabled ?? true,
            input_cost_usd_per_mtok: m.pricing?.input_cost_usd_per_mtok || 0,
            output_cost_usd_per_mtok: m.pricing?.output_cost_usd_per_mtok || 0,
            usd_cost_per_call: m.pricing?.usd_per_call || 0,
            is_active: true,
            icon: m.icon,
          }))
        setTemplates(mappedTemplates)
      }
    } catch (error) {
      console.error("Failed to fetch templates:", error)
    } finally {
      setLoading(false)
    }
  }

  if (loading) {
    return (
      <Card>
        <CardContent className="pt-6">
          <LoadingState loading={loading}>
            <SkeletonRows count={5} height="h-12" />
          </LoadingState>
        </CardContent>
      </Card>
    )
  }

  // 按模型类型分组
  const textModels = templates.filter(t => t.model_type === 'text')
  const imageModels = templates.filter(t => t.model_type === 'image')
  const transcriptionModels = templates.filter(t => t.model_type === 'transcription')
  const threeDModels = templates.filter(t => t.model_type === '3d')

  const getStatusBadge = () => {
    return (
      <Badge variant="default" className="text-green-600 bg-green-50 border-green-200">
        <CheckCircle className="w-3 h-3 mr-1" />
        可用
      </Badge>
    )
  }

  const getBillingInfo = (template: PlatformTemplate) => {
    if (!template.billing_enabled) {
      return (
        <div className="text-sm">
          <span className="text-green-600 font-medium">免费</span>
        </div>
      )
    }

    // 转换为数字
    const inputCost = Number(template.input_cost_usd_per_mtok) || 0
    const outputCost = Number(template.output_cost_usd_per_mtok) || 0
    const costPerCall = Number(template.usd_cost_per_call) || 0

    return (
      <TooltipProvider>
        <Tooltip>
          <TooltipTrigger asChild>
            <div className="space-y-1 cursor-help">
              <div className="flex items-center gap-2">
                <DollarSign className="w-3 h-3 text-gray-500" />
                {template.billing_mode === 'token' && (
                  <span className="text-sm font-medium">
                    入: {formatPrice(inputCost, 4)}/M
                  </span>
                )}
                {template.billing_mode === 'call' && (
                  <span className="text-sm font-medium">
                    {formatPrice(costPerCall, 4)}/次
                  </span>
                )}
                {template.billing_mode === 'hybrid' && (
                  <span className="text-sm font-medium">混合计费</span>
                )}
              </div>
              {template.billing_mode === 'token' && (
                <div className="text-xs text-gray-500">
                  出: {formatPrice(outputCost, 4, 'CNY')}/M
                </div>
              )}
            </div>
          </TooltipTrigger>
          <TooltipContent>
            <div className="text-xs space-y-1">
              {template.billing_mode === 'token' && (
                <>
                  <div>输入: {formatPrice(inputCost, 4, 'CNY')}/M tokens</div>
                  <div>输出: {formatPrice(outputCost, 4, 'CNY')}/M tokens</div>
                </>
              )}
              {template.billing_mode === 'call' && (
                <div>每次调用: {formatPrice(costPerCall, 4, 'CNY')}</div>
              )}
              {template.billing_mode === 'hybrid' && (
                <>
                  <div>每次调用: {formatPrice(costPerCall, 4, 'CNY')}</div>
                  <div>输入: {formatPrice(inputCost, 4, 'CNY')}/M tokens</div>
                  <div>输出: {formatPrice(outputCost, 4, 'CNY')}/M tokens</div>
                </>
              )}
            </div>
          </TooltipContent>
        </Tooltip>
      </TooltipProvider>
    )
  }

  const renderModelRows = (modelsList: PlatformTemplate[]) => {
    return modelsList.map((template) => (
      <TableRow key={template.id} className="hover:bg-gray-50/50 border-gray-200">
        <TableCell className="font-medium text-gray-900">
          <div className="flex items-center gap-3">
            <ModelIcon
              icon={template.icon}
              provider={template.provider}
              modelName={template.model_name}
              className="h-5 w-5"
            />
            <span>{template.model_name}</span>
            <CopyButton text={template.model_name} />
          </div>
        </TableCell>
        <TableCell>
          <Badge variant="outline" className="text-xs">
            {template.provider}
          </Badge>
        </TableCell>
        <TableCell className="text-sm text-gray-600">
          {template.corresponding_model_name}
        </TableCell>
        <TableCell>
          <Badge
            variant={
              template.model_type === "image" ? "secondary" :
              template.model_type === "transcription" ? "default" :
              template.model_type === "3d" ? "destructive" :
              "outline"
            }
            className="text-xs"
          >
            {template.model_type === "image" ? "图像" :
             template.model_type === "transcription" ? "语音转文字" :
             template.model_type === "3d" ? "3D生成" :
             "文本"}
          </Badge>
        </TableCell>
        <TableCell>
          <Badge variant="secondary">
            {template.billing_mode === 'token' && '按Token计费'}
            {template.billing_mode === 'call' && '按调用计费'}
            {template.billing_mode === 'hybrid' && '混合计费'}
          </Badge>
        </TableCell>
        <TableCell>{getBillingInfo(template)}</TableCell>
        <TableCell>{getStatusBadge()}</TableCell>
      </TableRow>
    ))
  }

  return (
    <Card>
      <CardContent>
        {templates.length === 0 ? (
          <div className="text-center py-16">
            <div className="w-20 h-20 bg-gradient-to-br from-blue-100 to-blue-200 rounded-full flex items-center justify-center mx-auto mb-6">
              <PencilLine className="h-10 w-10 text-blue-600" />
            </div>
            <h3 className="text-xl font-semibold text-gray-900 mb-3">暂无可用模型</h3>
            <p className="text-gray-600 mb-8 max-w-md mx-auto">
              平台暂时没有配置可用的AI模型，请联系管理员。
            </p>
          </div>
        ) : (
          <div className="space-y-4">


            {/* 文本生成模型 */}
            {textModels.length > 0 && (
              <div className="space-y-4 pt-6">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <PencilLine className="h-5 w-5 text-blue-600" />
                    <h3 className="text-lg font-semibold text-gray-900">文本生成模型</h3>
                    <Badge variant="secondary" className="bg-blue-100 text-blue-700 border-blue-200">
                      {textModels.length}
                    </Badge>
                  </div>
                </div>
                <div className="border border-gray-200 rounded-lg overflow-hidden shadow-sm">
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-blue-50/50 hover:bg-blue-50/50 border-gray-200">
                        <TableHead className="font-semibold text-gray-900">模型名称</TableHead>
                        <TableHead className="font-semibold text-gray-900">Provider</TableHead>
                        <TableHead className="font-semibold text-gray-900">实际模型</TableHead>
                        <TableHead className="font-semibold text-gray-900">模型类型</TableHead>
                        <TableHead className="font-semibold text-gray-900">计费模式</TableHead>
                        <TableHead className="font-semibold text-gray-900">费用</TableHead>
                        <TableHead className="font-semibold text-gray-900">状态</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {renderModelRows(textModels)}
                    </TableBody>
                  </Table>
                </div>
              </div>
            )}

            {/* 图像生成模型 */}
            {imageModels.length > 0 && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <ImageIcon className="h-5 w-5 text-purple-600" />
                    <h3 className="text-lg font-semibold text-gray-900">图像生成模型</h3>
                    <Badge variant="secondary" className="bg-purple-100 text-purple-700 border-purple-200">
                      {imageModels.length}
                    </Badge>
                  </div>
                </div>
                <div className="border border-gray-200 rounded-lg overflow-hidden shadow-sm">
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-purple-50/50 hover:bg-purple-50/50 border-gray-200">
                        <TableHead className="font-semibold text-gray-900">模型名称</TableHead>
                        <TableHead className="font-semibold text-gray-900">Provider</TableHead>
                        <TableHead className="font-semibold text-gray-900">实际模型</TableHead>
                        <TableHead className="font-semibold text-gray-900">模型类型</TableHead>
                        <TableHead className="font-semibold text-gray-900">计费模式</TableHead>
                        <TableHead className="font-semibold text-gray-900">费用</TableHead>
                        <TableHead className="font-semibold text-gray-900">状态</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {renderModelRows(imageModels)}
                    </TableBody>
                  </Table>
                </div>
              </div>
            )}

            {/* 语音转录模型 */}
            {transcriptionModels.length > 0 && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Ear className="h-5 w-5 text-green-600" />
                    <h3 className="text-lg font-semibold text-gray-900">语音转录模型</h3>
                    <Badge variant="secondary" className="bg-green-100 text-green-700 border-green-200">
                      {transcriptionModels.length}
                    </Badge>
                  </div>
                </div>
                <div className="border border-gray-200 rounded-lg overflow-hidden shadow-sm">
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-green-50/50 hover:bg-green-50/50 border-gray-200">
                        <TableHead className="font-semibold text-gray-900">模型名称</TableHead>
                        <TableHead className="font-semibold text-gray-900">Provider</TableHead>
                        <TableHead className="font-semibold text-gray-900">实际模型</TableHead>
                        <TableHead className="font-semibold text-gray-900">模型类型</TableHead>
                        <TableHead className="font-semibold text-gray-900">计费模式</TableHead>
                        <TableHead className="font-semibold text-gray-900">费用</TableHead>
                        <TableHead className="font-semibold text-gray-900">状态</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {renderModelRows(transcriptionModels)}
                    </TableBody>
                  </Table>
                </div>
              </div>
            )}

            {/* 3D生成模型 */}
            {threeDModels.length > 0 && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Box className="h-5 w-5 text-red-600" />
                    <h3 className="text-lg font-semibold text-gray-900">3D生成模型</h3>
                    <Badge variant="secondary" className="bg-red-100 text-red-700 border-red-200">
                      {threeDModels.length}
                    </Badge>
                  </div>
                </div>
                <div className="border border-gray-200 rounded-lg overflow-hidden shadow-sm">
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-red-50/50 hover:bg-red-50/50 border-gray-200">
                        <TableHead className="font-semibold text-gray-900">模型名称</TableHead>
                        <TableHead className="font-semibold text-gray-900">Provider</TableHead>
                        <TableHead className="font-semibold text-gray-900">实际模型</TableHead>
                        <TableHead className="font-semibold text-gray-900">模型类型</TableHead>
                        <TableHead className="font-semibold text-gray-900">计费模式</TableHead>
                        <TableHead className="font-semibold text-gray-900">费用</TableHead>
                        <TableHead className="font-semibold text-gray-900">状态</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {renderModelRows(threeDModels)}
                    </TableBody>
                  </Table>
                </div>
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  )
}
