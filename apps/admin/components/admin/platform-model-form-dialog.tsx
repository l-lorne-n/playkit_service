"use client"

import { useState } from "react"
import { Button } from "@playkit/ui"
import { Input } from "@playkit/ui"
import { Label } from "@playkit/ui"
import { Checkbox } from "@playkit/ui"
import { Switch } from "@playkit/ui"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@playkit/ui"
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@playkit/ui"
import { Popover, PopoverContent, PopoverTrigger } from "@playkit/ui"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@playkit/ui"
import { Plus, Loader2, Check, ChevronsUpDown, Layers } from "lucide-react"
import { Slider } from "@playkit/ui"
import { PREDEFINED_PROVIDERS } from "@/lib/provider-definitions"
import { isProviderAvailableInCurrentRegion } from "@/lib/region-utils"
import { IconSelector } from "@/components/shared/icon-selector"
import { I18nInput } from "@playkit/ui"
import { type I18nValue } from "@/lib/i18n-utils"
import { DEFAULT_ASPECT_RATIO_MAP } from "@/lib/aspect-ratio-presets"

// 表单模式
export type FormMode = 'create' | 'edit'

// Provider Group 类型
export interface ProviderGroup {
  id: string
  model_name: string
  model_type: string
}

// 表单数据接口
export interface PlatformModelFormData {
  modelName: string
  correspondingModelName: string
  provider: string
  baseUrl: string
  apiKey: string
  keyType: "direct" | "reference"
  keyReference: string
  creditPerCall: number
  usdCostPerCall: number
  inputCostUsdPerMtok: number
  outputCostUsdPerMtok: number
  usageLimitUsd: number
  billingEnabled: boolean
  billingMode: "token" | "call" | "hybrid"
  modelType: "text" | "image" | "transcription" | "3d"
  modelDescription: I18nValue | string
  series: string
  icon: string | null
  speed: number | null
  isRecommended: boolean
  sizeValidationMode: 'free' | 'multiplier' | 'enum' | 'aspectRatio'
  sizeValidationMaxWidth?: number
  sizeValidationMaxHeight?: number
  sizeValidationMultiplier?: number
  sizeValidationEnum?: string[]
  sizeAspectRatioMap?: Record<string, string>
  originalKeyType?: "direct" | "reference"
  // Provider Group fields
  groupId?: string | null
  weight?: number
  // Image input capability fields
  supportsImageInput?: boolean
  maxInputImages?: number | null
}

// SeriesCombobox 组件（从 platform-models-management.tsx 提取）
function SeriesCombobox({
  value,
  onValueChange,
  open,
  onOpenChange,
  availableSeries,
  placeholder = "选择或输入 Series...",
  className = "",
}: {
  value: string
  onValueChange: (value: string) => void
  open: boolean
  onOpenChange: (open: boolean) => void
  availableSeries: string[]
  placeholder?: string
  className?: string
}) {
  const [inputValue, setInputValue] = useState("")

  const handleSelect = (selectedValue: string) => {
    onValueChange(selectedValue)
    setInputValue("")
    onOpenChange(false)
  }

  const handleCreate = () => {
    if (inputValue) {
      onValueChange(inputValue)
      setInputValue("")
      onOpenChange(false)
    }
  }

  const filteredSeries =
    inputValue === ""
      ? availableSeries
      : availableSeries.filter(series =>
          series.toLowerCase().includes(inputValue.toLowerCase())
        )

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          role="combobox"
          aria-expanded={open}
          className={`w-full justify-between ${className}`}
        >
          {value || placeholder}
          <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
        <Command>
          <CommandInput
            placeholder={placeholder}
            value={inputValue}
            onValueChange={setInputValue}
          />
          <CommandList>
            <CommandEmpty>
              <div className="p-2">
                <Button
                  variant="ghost"
                  className="w-full justify-start"
                  onClick={handleCreate}
                >
                  <Plus className="mr-2 h-4 w-4" />
                  创建 "{inputValue}"
                </Button>
              </div>
            </CommandEmpty>
            {filteredSeries.length > 0 && (
              <CommandGroup>
                {filteredSeries.map(series => (
                  <CommandItem
                    key={series}
                    value={series}
                    onSelect={() => handleSelect(series)}
                  >
                    <Check
                      className={`mr-2 h-4 w-4 ${
                        value === series ? "opacity-100" : "opacity-0"
                      }`}
                    />
                    {series}
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  )
}

// 格式化密钥描述
function formatKeyDescription(key: any) {
  const getExpiryStatus = () => {
    if (!key.expires_at) return { status: 'valid' }
    const expiryDate = new Date(key.expires_at)
    const now = new Date()
    const diffTime = expiryDate.getTime() - now.getTime()
    const daysRemaining = Math.ceil(diffTime / (1000 * 60 * 60 * 24))
    if (daysRemaining <= 0) return { status: 'expired', message: '已过期' }
    if (daysRemaining <= 15) return { status: 'warning', message: `${daysRemaining}天后过期` }
    return { status: 'valid', message: `${daysRemaining}天后过期` }
  }
  const expiryStatus = getExpiryStatus()
  let description = key.description || key.key_name
  if (expiryStatus.message) {
    description += ` (${expiryStatus.message})`
  }
  return { description, status: expiryStatus.status }
}

interface PlatformModelFormDialogProps {
  mode: FormMode
  open: boolean
  onOpenChange: (open: boolean) => void
  formData: PlatformModelFormData
  setFormData: (data: PlatformModelFormData) => void
  onSubmit: () => void
  submitting: boolean
  availableSeries: string[]
  availableVaultKeys: any[]
  vaultKeysLoading: boolean
  // 回调函数
  onModelTypeChange: (type: "text" | "image" | "transcription" | "3d") => void
  onProviderChange: (provider: string) => void
  onKeyTypeChange: (keyType: "direct" | "reference") => void
  // 状态
  seriesComboOpen: boolean
  setSeriesComboOpen: (open: boolean) => void
  // 可选触发器
  trigger?: React.ReactNode
  // Provider Groups (optional)
  availableGroups?: ProviderGroup[]
  groupsLoading?: boolean
}

export function PlatformModelFormDialog({
  mode,
  open,
  onOpenChange,
  formData,
  setFormData,
  onSubmit,
  submitting,
  availableSeries,
  availableVaultKeys,
  vaultKeysLoading,
  onModelTypeChange,
  onProviderChange,
  onKeyTypeChange,
  seriesComboOpen,
  setSeriesComboOpen,
  trigger,
  availableGroups = [],
  groupsLoading = false,
}: PlatformModelFormDialogProps) {
  const isEditMode = mode === 'edit'
  const idPrefix = isEditMode ? 'edit_' : ''

  const title = isEditMode ? '编辑平台模型模板' : '添加平台模型模板'
  const description = isEditMode ? '修改平台模型模板信息' : '创建新的平台模型模板。'
  const submitText = isEditMode ? '更新' : '创建'

  // 渲染密钥选择区域
  const renderKeySelection = () => (
    <>
      {/* 编辑模式下且原来使用引用密钥时，不允许切换 */}
      {isEditMode && formData.originalKeyType === 'reference' ? null : (
        <div>
          <Label htmlFor={`${idPrefix}keyType`}>密钥配置方式 *</Label>
          <Select value={formData.keyType} onValueChange={(value: "direct" | "reference") => onKeyTypeChange(value)}>
            <SelectTrigger id={`${idPrefix}keyType`}>
              <SelectValue placeholder="选择密钥配置方式" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="direct">直接输入密钥</SelectItem>
              <SelectItem value="reference">使用密钥库引用</SelectItem>
            </SelectContent>
          </Select>
        </div>
      )}

      {formData.keyType === "direct" ? (
        <div>
          <Label htmlFor={`${idPrefix}apiKey`}>API Key</Label>
          <Input
            id={`${idPrefix}apiKey`}
            type="password"
            value={formData.apiKey}
            onChange={(e) => setFormData({ ...formData, apiKey: e.target.value })}
            placeholder={isEditMode ? "如需修改，请输入新的密钥" : "请输入API密钥"}
          />
          {isEditMode && <p className="text-xs text-gray-500 mt-1">为安全起见，此处不显示旧密钥。留空则不修改。</p>}
        </div>
      ) : (
        <div>
          <Label htmlFor={`${idPrefix}keyReference`}>密钥库引用 *</Label>
          <Select
            value={formData.keyReference || undefined}
            onValueChange={(value) => setFormData({ ...formData, keyReference: value })}
          >
            <SelectTrigger>
              <SelectValue placeholder={vaultKeysLoading ? "加载中..." : "选择密钥"} />
            </SelectTrigger>
            <SelectContent>
              {vaultKeysLoading ? (
                <div className="flex items-center justify-center p-2 text-sm text-muted-foreground">
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />加载中...
                </div>
              ) : availableVaultKeys.length === 0 ? (
                <div className="p-2 text-center text-sm text-muted-foreground">该供应商暂无可用密钥</div>
              ) : (
                availableVaultKeys
                  .filter(key => key.is_active)
                  .map((key) => {
                    const keyInfo = formatKeyDescription(key)
                    const keyReference = `${key.provider}:${key.key_name}`
                    return (
                      <SelectItem
                        key={key.id}
                        value={keyReference}
                        className={keyInfo.status === 'expired' ? 'text-red-500' : keyInfo.status === 'warning' ? 'text-amber-600' : ''}
                      >
                        <div className="flex items-center space-x-2">
                          <span className="font-medium">{key.key_name}</span>
                          {keyInfo.status === 'expired' && <span className="text-xs text-red-500">已过期</span>}
                          {keyInfo.status === 'warning' && <span className="text-xs text-amber-600">⚠️</span>}
                        </div>
                        <div className="text-xs text-gray-500">{keyInfo.description}</div>
                      </SelectItem>
                    )
                  })
              )}
            </SelectContent>
          </Select>
          <p className="text-xs text-gray-500 mt-1">选择要使用的密钥库密钥，显示密钥名称、描述和有效期状态。</p>
        </div>
      )}
    </>
  )

  // 渲染图像尺寸验证配置
  const renderImageSizeValidation = () => (
    <div className="space-y-4 p-4 border rounded-lg bg-gray-50">
      <h4 className="font-medium text-gray-900">图像尺寸验证配置</h4>
      <div>
        <Label htmlFor={`${idPrefix}sizeValidationMode`}>验证模式 *</Label>
        <Select
          value={formData.sizeValidationMode}
          onValueChange={(value: 'free' | 'multiplier' | 'enum' | 'aspectRatio') =>
            setFormData({ ...formData, sizeValidationMode: value })
          }
        >
          <SelectTrigger>
            <SelectValue placeholder="选择验证模式" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="free">自由模式 - 只限制最大尺寸</SelectItem>
            <SelectItem value="multiplier">倍数模式 - 尺寸必须是指定倍数</SelectItem>
            <SelectItem value="enum">枚举模式 - 只允许预设尺寸</SelectItem>
            <SelectItem value="aspectRatio">宽高比模式 - 自动转换 size 为 aspectRatio</SelectItem>
          </SelectContent>
        </Select>
      </div>
      {(formData.sizeValidationMode === 'free' || formData.sizeValidationMode === 'multiplier') && (
        <div className="grid grid-cols-2 gap-4">
          <div>
            <Label htmlFor={`${idPrefix}sizeValidationMaxWidth`}>最大宽度 (px)</Label>
            <Input
              id={`${idPrefix}sizeValidationMaxWidth`}
              type="number"
              value={formData.sizeValidationMaxWidth || ''}
              onChange={(e) => setFormData({ ...formData, sizeValidationMaxWidth: parseInt(e.target.value) || undefined })}
              placeholder="例如: 4096"
            />
          </div>
          <div>
            <Label htmlFor={`${idPrefix}sizeValidationMaxHeight`}>最大高度 (px)</Label>
            <Input
              id={`${idPrefix}sizeValidationMaxHeight`}
              type="number"
              value={formData.sizeValidationMaxHeight || ''}
              onChange={(e) => setFormData({ ...formData, sizeValidationMaxHeight: parseInt(e.target.value) || undefined })}
              placeholder="例如: 4096"
            />
          </div>
        </div>
      )}
      {formData.sizeValidationMode === 'multiplier' && (
        <div>
          <Label htmlFor={`${idPrefix}sizeValidationMultiplier`}>倍数值 *</Label>
          <Input
            id={`${idPrefix}sizeValidationMultiplier`}
            type="number"
            value={formData.sizeValidationMultiplier || ''}
            onChange={(e) => setFormData({ ...formData, sizeValidationMultiplier: parseInt(e.target.value) || undefined })}
            placeholder="例如: 64 (尺寸必须是64的倍数)"
          />
        </div>
      )}
      {formData.sizeValidationMode === 'enum' && (
        <div>
          <Label htmlFor={`${idPrefix}sizeValidationEnum`}>允许的尺寸列表 *</Label>
          <Input
            id={`${idPrefix}sizeValidationEnum`}
            value={formData.sizeValidationEnum?.join(', ') || ''}
            onChange={(e) => {
              const value = e.target.value
              setFormData({
                ...formData,
                sizeValidationEnum: value ? [value] : undefined
              })
            }}
            onBlur={(e) => {
              const value = e.target.value.trim()
              if (value === '') {
                setFormData({ ...formData, sizeValidationEnum: undefined })
              } else {
                setFormData({
                  ...formData,
                  sizeValidationEnum: value.split(',').map(s => s.trim()).filter(s => s)
                })
              }
            }}
            placeholder='例如: 512x512, 1024x1024, 1792x1024'
          />
          <p className="text-xs text-gray-500 mt-1">用逗号分隔多个尺寸，格式如: 宽x高</p>
        </div>
      )}
      {formData.sizeValidationMode === 'aspectRatio' && (
        <div>
          <Label>选择允许的尺寸映射 *</Label>
          <p className="text-xs text-gray-500 mb-2">选择后，用户输入的 size 会自动转换为对应的 aspectRatio</p>
          <div className="grid grid-cols-2 gap-2 mt-2">
            {Object.entries(DEFAULT_ASPECT_RATIO_MAP).map(([size, ratio]) => {
              const isSelected = formData.sizeAspectRatioMap?.[size] === ratio
              return (
                <label
                  key={size}
                  className={`flex items-center gap-2 p-2 border rounded cursor-pointer hover:bg-gray-100 ${isSelected ? 'bg-blue-50 border-blue-300' : ''}`}
                >
                  <Checkbox
                    checked={isSelected}
                    onCheckedChange={(checked) => {
                      const currentMap = formData.sizeAspectRatioMap || {}
                      if (checked) {
                        setFormData({
                          ...formData,
                          sizeAspectRatioMap: { ...currentMap, [size]: ratio }
                        })
                      } else {
                        const { [size]: _, ...rest } = currentMap
                        setFormData({
                          ...formData,
                          sizeAspectRatioMap: Object.keys(rest).length > 0 ? rest : undefined
                        })
                      }
                    }}
                  />
                  <span className="text-sm font-mono">{size}</span>
                  <span className="text-xs text-gray-500">→ {ratio}</span>
                </label>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )

  // 渲染图像输入能力配置
  const renderImageInputCapability = () => (
    <div className="space-y-4 p-4 border rounded-lg bg-gray-50">
      <h4 className="font-medium text-gray-900">图像输入能力配置</h4>
      <p className="text-xs text-gray-500">配置此模型是否支持 img2img（图生图）功能</p>
      
      <div className="flex items-center justify-between">
        <div className="space-y-0.5">
          <Label htmlFor={`${idPrefix}supportsImageInput`}>支持图像输入</Label>
          <p className="text-xs text-gray-500">启用后允许用户上传图像作为输入（img2img）</p>
        </div>
        <Switch
          id={`${idPrefix}supportsImageInput`}
          checked={formData.supportsImageInput || false}
          onCheckedChange={(checked) => setFormData({
            ...formData,
            supportsImageInput: checked,
            maxInputImages: checked ? (formData.maxInputImages ?? 1) : undefined
          })}
        />
      </div>

      {formData.supportsImageInput && (
        <div>
          <Label htmlFor={`${idPrefix}maxInputImages`}>最大输入图像数量</Label>
          <Input
            id={`${idPrefix}maxInputImages`}
            type="number"
            min="1"
            max="10"
            value={formData.maxInputImages ?? ''}
            onChange={(e) => {
              const value = e.target.value
              setFormData({
                ...formData,
                maxInputImages: value ? parseInt(value) : null
              })
            }}
            placeholder="留空表示不限制（最多10张）"
          />
          <p className="text-xs text-gray-500 mt-1">设置用户可以上传的最大图像数量，留空表示不限制</p>
        </div>
      )}
    </div>
  )

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {trigger && <DialogTrigger asChild>{trigger}</DialogTrigger>}
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {/* 基本信息 */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label htmlFor={`${idPrefix}modelName`}>客户端模型名称 *</Label>
              <Input
                id={`${idPrefix}modelName`}
                value={formData.modelName}
                onChange={(e) => setFormData({ ...formData, modelName: e.target.value })}
                placeholder="例如: gpt-4o, dalle-3"
              />
            </div>
            <div>
              <Label htmlFor={`${idPrefix}series`}>模型系列 *</Label>
              <SeriesCombobox
                value={formData.series}
                onValueChange={(value) => setFormData({ ...formData, series: value })}
                open={seriesComboOpen}
                onOpenChange={setSeriesComboOpen}
                availableSeries={availableSeries}
              />
            </div>
          </div>

          {/* 描述 */}
          <div>
            <I18nInput
              label="模型描述"
              id={`${idPrefix}modelDescription`}
              value={formData.modelDescription}
              onChange={(value) => setFormData({ ...formData, modelDescription: value })}
            />
          </div>

          {/* 图标选择 */}
          <IconSelector
            value={formData.icon}
            onChange={(icon) => setFormData({ ...formData, icon })}
          />

          {/* 速度 */}
          <div>
            <Label>模型速度</Label>
            <Select
              value={formData.speed?.toString() || "none"}
              onValueChange={(value) =>
                setFormData({ ...formData, speed: value === "none" ? null : parseInt(value) })
              }
            >
              <SelectTrigger>
                <SelectValue placeholder="选择速度等级" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">未设置</SelectItem>
                <SelectItem value="1">🐢 1 - 慢</SelectItem>
                <SelectItem value="2">⚡ 2 - 较慢</SelectItem>
                <SelectItem value="3">⚡⚡ 3 - 中等</SelectItem>
                <SelectItem value="4">⚡⚡⚡ 4 - 较快</SelectItem>
                <SelectItem value="5">⚡⚡⚡⚡ 5 - 快</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* 实际模型名称 */}
          <div>
            <Label htmlFor={`${idPrefix}correspondingModelName`}>实际模型名称 *</Label>
            <Input
              id={`${idPrefix}correspondingModelName`}
              value={formData.correspondingModelName}
              onChange={(e) => setFormData({ ...formData, correspondingModelName: e.target.value })}
              placeholder="例如: gpt-4o, dall-e-3"
            />
          </div>

          {/* 模型类型 */}
          <div>
            <Label>模型类型</Label>
            <Select value={formData.modelType} onValueChange={(v) => onModelTypeChange(v as "text" | "image" | "transcription" | "3d")}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="text">文本模型</SelectItem>
                <SelectItem value="image">图像模型</SelectItem>
                <SelectItem value="transcription">语音转文本模型</SelectItem>
                <SelectItem value="3d">3D模型生成</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* 供应商 */}
          <div>
            <Label htmlFor={`${idPrefix}provider`}>供应商 *</Label>
            <Select value={formData.provider} onValueChange={onProviderChange}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {Object.entries(PREDEFINED_PROVIDERS)
                  .filter(([_, config]) =>
                    isProviderAvailableInCurrentRegion(config.regionLock) &&
                    (config.supportedModelTypes as readonly string[])?.includes(formData.modelType)
                  )
                  .map(([key, config]) => (
                    <SelectItem key={key} value={key}>{config.name}</SelectItem>
                  ))}
              </SelectContent>
            </Select>
          </div>

          {/* Base URL */}
          <div>
            <Label htmlFor={`${idPrefix}baseUrl`}>Base URL *</Label>
            <Input
              id={`${idPrefix}baseUrl`}
              value={formData.baseUrl}
              onChange={(e) => setFormData({ ...formData, baseUrl: e.target.value })}
              placeholder={PREDEFINED_PROVIDERS[formData.provider as keyof typeof PREDEFINED_PROVIDERS]?.native ? "无需填写" : "https://api.openai.com/v1/"}
              disabled={PREDEFINED_PROVIDERS[formData.provider as keyof typeof PREDEFINED_PROVIDERS]?.native}
            />
          </div>

          {/* 密钥配置 */}
          {renderKeySelection()}

          {/* 计费模式 */}
          <div>
            <Label htmlFor={`${idPrefix}billingMode`}>计费模式 *</Label>
            <Select value={formData.billingMode} onValueChange={(value: "token" | "call" | "hybrid") => setFormData({ ...formData, billingMode: value })}>
              <SelectTrigger><SelectValue placeholder="选择计费模式" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="token">仅Token计费</SelectItem>
                <SelectItem value="call">仅按次计费</SelectItem>
                <SelectItem value="hybrid">混合计费</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* 按次计费成本 */}
          {(formData.billingMode === "call" || formData.billingMode === "hybrid") && (
            <div>
              <Label htmlFor={`${idPrefix}usdCostPerCall`}>调用成本 ($) *</Label>
              <Input
                id={`${idPrefix}usdCostPerCall`}
                type="number"
                step="0.01"
                value={formData.usdCostPerCall}
                onChange={(e) => setFormData({ ...formData, usdCostPerCall: parseFloat(e.target.value) || 0 })}
              />
            </div>
          )}

          {/* Token计费成本 */}
          {(formData.billingMode === "token" || formData.billingMode === "hybrid") && (
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label htmlFor={`${idPrefix}inputCostUsdPerMtok`}>输入成本 ($/百万Token) *</Label>
                <Input
                  id={`${idPrefix}inputCostUsdPerMtok`}
                  type="number"
                  step="0.0001"
                  value={formData.inputCostUsdPerMtok}
                  onChange={(e) => setFormData({ ...formData, inputCostUsdPerMtok: parseFloat(e.target.value) || 0 })}
                />
              </div>
              <div>
                <Label htmlFor={`${idPrefix}outputCostUsdPerMtok`}>输出成本 ($/百万Token) *</Label>
                <Input
                  id={`${idPrefix}outputCostUsdPerMtok`}
                  type="number"
                  step="0.0001"
                  value={formData.outputCostUsdPerMtok}
                  onChange={(e) => setFormData({ ...formData, outputCostUsdPerMtok: parseFloat(e.target.value) || 0 })}
                />
              </div>
            </div>
          )}

          {/* 图像尺寸验证（仅图像模型） */}
          {formData.modelType === "image" && renderImageSizeValidation()}

          {/* 图像输入能力配置（图像模型和文本模型） */}
          {(formData.modelType === "image" || formData.modelType === "text") && renderImageInputCapability()}

          {/* Provider Group 配置 */}
          {availableGroups.length > 0 && (
            <div className="space-y-4 p-4 border rounded-lg bg-muted/30">
              <div className="flex items-center gap-2">
                <Layers className="h-4 w-4 text-muted-foreground" />
                <h4 className="font-medium text-sm">Provider Group 配置</h4>
              </div>

              <div>
                <Label htmlFor={`${idPrefix}groupId`}>关联到 Provider Group</Label>
                <Select
                  value={formData.groupId || "none"}
                  onValueChange={(value) => setFormData({
                    ...formData,
                    groupId: value === "none" ? null : value,
                    weight: value === "none" ? undefined : (formData.weight ?? 100)
                  })}
                >
                  <SelectTrigger>
                    <SelectValue placeholder={groupsLoading ? "加载中..." : "选择一个 Group"} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">不关联到任何 Group</SelectItem>
                    {availableGroups
                      .filter(g => g.model_type === formData.modelType)
                      .map((group) => (
                        <SelectItem key={group.id} value={group.id}>
                          {group.model_name}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground mt-1">
                  将此模板关联到一个 Provider Group 以启用多 Provider 支持
                </p>
              </div>

              {formData.groupId && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label htmlFor={`${idPrefix}weight`}>权重 (Weight)</Label>
                    <span className="text-sm font-medium">{formData.weight ?? 100}</span>
                  </div>
                  <Slider
                    id={`${idPrefix}weight`}
                    value={[formData.weight ?? 100]}
                    onValueChange={([value]) => setFormData({ ...formData, weight: value })}
                    min={0}
                    max={100}
                    step={5}
                    className="w-full"
                  />
                  <p className="text-xs text-muted-foreground">
                    权重决定流量分配比例，0 表示仅作为 failover 备用
                  </p>
                </div>
              )}
            </div>
          )}

          {/* 开关选项 */}
          <div className="flex items-center space-x-2">
            <Checkbox
              id={`${idPrefix}billingEnabled`}
              checked={formData.billingEnabled}
              onCheckedChange={(checked) => setFormData({ ...formData, billingEnabled: !!checked })}
            />
            <Label htmlFor={`${idPrefix}billingEnabled`} className="text-sm font-medium">
              启用开发者账户计费
            </Label>
          </div>

          <div className="flex items-center justify-between p-3 border rounded-lg bg-yellow-50">
            <div className="space-y-0.5">
              <Label htmlFor={`${idPrefix}isRecommended`} className="text-sm font-medium">推荐模型</Label>
              <p className="text-xs text-muted-foreground">标记为推荐模型，在模型列表中优先展示</p>
            </div>
            <Switch
              id={`${idPrefix}isRecommended`}
              checked={formData.isRecommended}
              onCheckedChange={(checked) => setFormData({ ...formData, isRecommended: checked })}
            />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>取消</Button>
          <Button onClick={onSubmit} disabled={submitting}>
            {submitting && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
            {submitText}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
