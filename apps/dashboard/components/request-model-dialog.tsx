"use client"

import { useState, useEffect } from "react"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@playkit/ui/dialog"
import { Button } from "@playkit/ui/button"
import { Input } from "@playkit/ui/input"
import { Textarea } from "@playkit/ui/textarea"
import { Badge } from "@playkit/ui/badge"
import { ScrollArea } from "@playkit/ui/scroll-area"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@playkit/ui/tabs"
import { LoadingSpinner } from "@playkit/ui/spinner"
import { toast } from "sonner"
import {
  Search,
  Sparkles,
  Image as ImageIcon,
  MessageSquare,
  Plus,
  Check,
  AlertCircle,
} from "lucide-react"
import { useTranslations } from "next-intl"

interface GatewayModel {
  id: string
  name: string
  description: string | null
  modelType: string
}

interface RequestModelDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function RequestModelDialog({ open, onOpenChange }: RequestModelDialogProps) {
  const t = useTranslations("dashboard.ai.requestModel")
  const [loading, setLoading] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [textModels, setTextModels] = useState<GatewayModel[]>([])
  const [imageModels, setImageModels] = useState<GatewayModel[]>([])
  const [searchTerm, setSearchTerm] = useState("")
  const [selectedModel, setSelectedModel] = useState<GatewayModel | null>(null)
  const [reason, setReason] = useState("")
  const [remainingCount, setRemainingCount] = useState(4)
  const [showCustomForm, setShowCustomForm] = useState(false)
  const [customModelName, setCustomModelName] = useState("")
  const [activeTab, setActiveTab] = useState("text")

  // 获取可用模型列表
  useEffect(() => {
    if (open) {
      fetchModels()
      fetchRemainingCount()
    }
  }, [open])

  const fetchModels = async () => {
    setLoading(true)
    try {
      const response = await fetch("/api/gateway-models")
      if (response.ok) {
        const data = await response.json()
        setTextModels(data.textModels || [])
        setImageModels(data.imageModels || [])
      } else {
        toast.error(t("fetchFailed"))
      }
    } catch (error) {
      console.error("Failed to fetch gateway models:", error)
      toast.error(t("fetchFailed"))
    } finally {
      setLoading(false)
    }
  }

  const fetchRemainingCount = async () => {
    try {
      const response = await fetch("/api/model-requests")
      if (response.ok) {
        const data = await response.json()
        setRemainingCount(data.remainingCount)
      }
    } catch (error) {
      console.error("Failed to fetch remaining count:", error)
    }
  }

  const handleSelectModel = (model: GatewayModel) => {
    setSelectedModel(model)
    setShowCustomForm(false)
    setCustomModelName("")
  }

  const handleShowCustomForm = () => {
    setSelectedModel(null)
    setShowCustomForm(true)
  }

  const handleSubmit = async () => {
    if (remainingCount <= 0) {
      toast.error(t("rateLimitExceeded"))
      return
    }

    const modelId = showCustomForm ? customModelName : selectedModel?.id
    const modelName = showCustomForm ? customModelName : selectedModel?.name
    const modelType = showCustomForm ? "other" : selectedModel?.modelType

    if (!modelId || !modelName) {
      toast.error(t("selectModelFirst"))
      return
    }

    setSubmitting(true)
    try {
      const response = await fetch("/api/model-requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          modelId,
          modelName,
          modelType,
          isCustom: showCustomForm,
          reason: reason || null,
        }),
      })

      if (response.ok) {
        const data = await response.json()
        toast.success(t("submitSuccess"))
        setRemainingCount(data.remainingCount)
        resetForm()
        onOpenChange(false)
      } else if (response.status === 429) {
        toast.error(t("rateLimitExceeded"))
      } else {
        toast.error(t("submitFailed"))
      }
    } catch (error) {
      console.error("Failed to submit model request:", error)
      toast.error(t("submitFailed"))
    } finally {
      setSubmitting(false)
    }
  }

  const resetForm = () => {
    setSelectedModel(null)
    setReason("")
    setShowCustomForm(false)
    setCustomModelName("")
    setSearchTerm("")
  }

  const filteredTextModels = textModels.filter(
    (m) =>
      m.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      m.id.toLowerCase().includes(searchTerm.toLowerCase()) ||
      m.description?.toLowerCase().includes(searchTerm.toLowerCase())
  )

  const filteredImageModels = imageModels.filter(
    (m) =>
      m.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      m.id.toLowerCase().includes(searchTerm.toLowerCase()) ||
      m.description?.toLowerCase().includes(searchTerm.toLowerCase())
  )

  const currentModels = activeTab === "text" ? filteredTextModels : filteredImageModels

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[85vh] flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-amber-500" />
            {t("title")}
          </DialogTitle>
          <DialogDescription>
            {t("description")}
          </DialogDescription>
        </DialogHeader>

        {/* 剩余次数提示 */}
        <div className="flex items-center gap-2 text-sm">
          <AlertCircle className="h-4 w-4 text-muted-foreground" />
          <span className="text-muted-foreground">
            {t("remainingRequests", { count: remainingCount })}
          </span>
        </div>

        {loading ? (
          <div className="flex items-center justify-center h-64">
            <LoadingSpinner />
          </div>
        ) : selectedModel || showCustomForm ? (
          // 选中模型后的表单
          <div className="space-y-4">
            <div className="p-4 border rounded-lg bg-muted/50">
              {showCustomForm ? (
                <div className="space-y-3">
                  <label className="text-sm font-medium">{t("customModelName")}</label>
                  <Input
                    value={customModelName}
                    onChange={(e) => setCustomModelName(e.target.value)}
                    placeholder={t("customModelPlaceholder")}
                  />
                </div>
              ) : (
                <div className="flex items-center gap-3">
                  {selectedModel?.modelType === "language" ? (
                    <MessageSquare className="h-5 w-5 text-blue-500" />
                  ) : (
                    <ImageIcon className="h-5 w-5 text-purple-500" />
                  )}
                  <div>
                    <div className="font-medium">{selectedModel?.name}</div>
                    <div className="text-sm text-muted-foreground">{selectedModel?.id}</div>
                  </div>
                </div>
              )}
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium">{t("reasonLabel")}</label>
              <Textarea
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder={t("reasonPlaceholder")}
                rows={3}
              />
              <p className="text-xs text-muted-foreground">{t("reasonOptional")}</p>
            </div>

            <div className="flex gap-2 justify-end">
              <Button
                variant="outline"
                onClick={() => {
                  setSelectedModel(null)
                  setShowCustomForm(false)
                }}
              >
                {t("back")}
              </Button>
              <Button
                onClick={handleSubmit}
                disabled={submitting || remainingCount <= 0 || (showCustomForm && !customModelName)}
              >
                {submitting ? (
                  <>
                    <LoadingSpinner className="mr-2 h-4 w-4" />
                    {t("submitting")}
                  </>
                ) : (
                  <>
                    <Check className="mr-2 h-4 w-4" />
                    {t("submit")}
                  </>
                )}
              </Button>
            </div>
          </div>
        ) : (
          // 模型选择列表
          <div className="space-y-4 flex-1 min-h-0">
            {/* 搜索框 */}
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder={t("searchPlaceholder")}
                className="pl-9"
              />
            </div>

            {/* 模型类型标签页 */}
            <Tabs value={activeTab} onValueChange={setActiveTab}>
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="text" className="flex items-center gap-2">
                  <MessageSquare className="h-4 w-4" />
                  {t("textModels")} ({filteredTextModels.length})
                </TabsTrigger>
                <TabsTrigger value="image" className="flex items-center gap-2">
                  <ImageIcon className="h-4 w-4" />
                  {t("imageModels")} ({filteredImageModels.length})
                </TabsTrigger>
              </TabsList>

              <TabsContent value="text" className="mt-4">
                <ScrollArea className="h-[280px]">
                  <div className="space-y-2 pr-4">
                    {filteredTextModels.map((model) => (
                      <ModelItem
                        key={model.id}
                        model={model}
                        onClick={() => handleSelectModel(model)}
                      />
                    ))}
                    {filteredTextModels.length === 0 && (
                      <div className="text-center text-muted-foreground py-8">
                        {t("noModelsFound")}
                      </div>
                    )}
                  </div>
                </ScrollArea>
              </TabsContent>

              <TabsContent value="image" className="mt-4">
                <ScrollArea className="h-[280px]">
                  <div className="space-y-2 pr-4">
                    {filteredImageModels.map((model) => (
                      <ModelItem
                        key={model.id}
                        model={model}
                        onClick={() => handleSelectModel(model)}
                      />
                    ))}
                    {filteredImageModels.length === 0 && (
                      <div className="text-center text-muted-foreground py-8">
                        {t("noModelsFound")}
                      </div>
                    )}
                  </div>
                </ScrollArea>
              </TabsContent>
            </Tabs>

            {/* 其他模型按钮 */}
            <Button
              variant="outline"
              className="w-full"
              onClick={handleShowCustomForm}
            >
              <Plus className="mr-2 h-4 w-4" />
              {t("otherModel")}
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}

function ModelItem({
  model,
  onClick,
}: {
  model: GatewayModel
  onClick: () => void
}) {
  return (
    <button
      onClick={onClick}
      className="w-full p-3 text-left rounded-lg border hover:bg-accent hover:border-primary transition-colors"
    >
      <div className="flex items-start gap-3">
        {model.modelType === "language" ? (
          <MessageSquare className="h-5 w-5 text-blue-500 mt-0.5 flex-shrink-0" />
        ) : (
          <ImageIcon className="h-5 w-5 text-purple-500 mt-0.5 flex-shrink-0" />
        )}
        <div className="flex-1 min-w-0">
          <div className="font-medium truncate">{model.name}</div>
          <div className="text-xs text-muted-foreground truncate">{model.id}</div>
          {model.description && (
            <div className="text-sm text-muted-foreground mt-1 line-clamp-2">
              {model.description}
            </div>
          )}
        </div>
      </div>
    </button>
  )
}

