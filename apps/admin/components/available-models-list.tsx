"use client"

import { useState, useEffect } from "react"
import { Badge } from "@playkit/ui"
import { Card, CardContent } from "@playkit/ui"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@playkit/ui"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@playkit/ui"
import { CheckCircle, DollarSign, PencilLine, Ear, Volume2, Image as ImageIcon, Box } from "lucide-react"
import { Skeleton } from "@playkit/ui"
import { CopyButton } from "@/components/copy-button"
import { ModelIcon } from "@/components/shared/model-icon"

interface PlatformTemplate {
  id: string
  model_name: string
  corresponding_model_name: string
  provider: string
  model_type: "text" | "image" | "transcription" | "tts" | "3d"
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

function formatUsd(amount: number, decimals: number = 4): string {
  return `$${amount.toFixed(decimals)}`
}

export function AvailableModelsList({ gameId }: AvailableModelsListProps) {
  const [templates, setTemplates] = useState<PlatformTemplate[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (gameId) {
      fetchTemplates()
    } else {
      setLoading(false)
    }
  }, [gameId])

  const fetchTemplates = async () => {
    if (!gameId) {
      setLoading(false)
      return
    }
    try {
      setLoading(true)
      const response = await fetch(`/api/admin/games/${gameId}/models`)
      if (response.ok) {
        const data = await response.json()
        setTemplates(data.models || [])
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
          <div className="space-y-3">
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} className="h-12 w-full" />
            ))}
          </div>
        </CardContent>
      </Card>
    )
  }

  const textModels = templates.filter(t => t.model_type === 'text')
  const imageModels = templates.filter(t => t.model_type === 'image')
  const transcriptionModels = templates.filter(t => t.model_type === 'transcription')
  const ttsModels = templates.filter(t => t.model_type === 'tts')
  const threeDModels = templates.filter(t => t.model_type === '3d')

  const getStatusBadge = () => (
    <Badge variant="default" className="text-green-600 bg-green-50 border-green-200">
      <CheckCircle className="w-3 h-3 mr-1" />
      可用
    </Badge>
  )

  const getBillingInfo = (template: PlatformTemplate) => {
    if (!template.billing_enabled) {
      return <span className="text-green-600 font-medium text-sm">免费</span>
    }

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
                  <span className="text-sm font-medium">入: {formatUsd(inputCost)}/M</span>
                )}
                {template.billing_mode === 'call' && (
                  <span className="text-sm font-medium">{formatUsd(costPerCall)}/次</span>
                )}
                {template.billing_mode === 'hybrid' && (
                  <span className="text-sm font-medium">混合计费</span>
                )}
              </div>
              {template.billing_mode === 'token' && (
                <div className="text-xs text-gray-500">出: {formatUsd(outputCost)}/M</div>
              )}
            </div>
          </TooltipTrigger>
          <TooltipContent>
            <div className="text-xs space-y-1">
              {template.billing_mode === 'token' && (
                <>
                  <div>输入: {formatUsd(inputCost)}/M tokens</div>
                  <div>输出: {formatUsd(outputCost)}/M tokens</div>
                </>
              )}
              {template.billing_mode === 'call' && (
                <div>每次调用: {formatUsd(costPerCall)}</div>
              )}
              {template.billing_mode === 'hybrid' && (
                <>
                  <div>每次调用: {formatUsd(costPerCall)}</div>
                  <div>输入: {formatUsd(inputCost)}/M tokens</div>
                  <div>输出: {formatUsd(outputCost)}/M tokens</div>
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
          <Badge variant="outline" className="text-xs">{template.provider}</Badge>
        </TableCell>
        <TableCell className="text-sm text-gray-600">{template.corresponding_model_name}</TableCell>
        <TableCell>
          <Badge
            variant={
              template.model_type === "image" ? "secondary" :
              template.model_type === "transcription" ? "default" :
              template.model_type === "tts" ? "default" :
              template.model_type === "3d" ? "destructive" :
              "outline"
            }
            className="text-xs"
          >
            {template.model_type === "image" ? "图像" :
             template.model_type === "transcription" ? "语音转文字" :
             template.model_type === "tts" ? "文字转语音" :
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

  const renderModelSection = (models: PlatformTemplate[], icon: React.ReactNode, title: string, color: string) => {
    if (models.length === 0) return null
    return (
      <div className="space-y-4">
        <div className="flex items-center gap-2">
          {icon}
          <h3 className="text-lg font-semibold text-gray-900">{title}</h3>
          <Badge variant="secondary" className={`bg-${color}-100 text-${color}-700 border-${color}-200`}>
            {models.length}
          </Badge>
        </div>
        <div className="border border-gray-200 rounded-lg overflow-hidden shadow-sm">
          <Table>
            <TableHeader>
              <TableRow className={`bg-${color}-50/50 hover:bg-${color}-50/50 border-gray-200`}>
                <TableHead className="font-semibold text-gray-900">模型名称</TableHead>
                <TableHead className="font-semibold text-gray-900">Provider</TableHead>
                <TableHead className="font-semibold text-gray-900">实际模型</TableHead>
                <TableHead className="font-semibold text-gray-900">模型类型</TableHead>
                <TableHead className="font-semibold text-gray-900">计费模式</TableHead>
                <TableHead className="font-semibold text-gray-900">费用</TableHead>
                <TableHead className="font-semibold text-gray-900">状态</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>{renderModelRows(models)}</TableBody>
          </Table>
        </div>
      </div>
    )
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
          <div className="space-y-4 pt-6">
            {renderModelSection(textModels, <PencilLine className="h-5 w-5 text-blue-600" />, "文本生成模型", "blue")}
            {renderModelSection(imageModels, <ImageIcon className="h-5 w-5 text-purple-600" />, "图像生成模型", "purple")}
            {renderModelSection(transcriptionModels, <Ear className="h-5 w-5 text-green-600" />, "语音转文字模型", "green")}
            {renderModelSection(ttsModels, <Volume2 className="h-5 w-5 text-teal-600" />, "文字转语音模型", "teal")}
            {renderModelSection(threeDModels, <Box className="h-5 w-5 text-red-600" />, "3D生成模型", "red")}
          </div>
        )}
      </CardContent>
    </Card>
  )
}
