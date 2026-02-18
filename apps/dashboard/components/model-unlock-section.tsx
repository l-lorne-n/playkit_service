"use client"

import { useState, useEffect, useCallback } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@playkit/ui"
import { Button } from "@playkit/ui"
import { Badge } from "@playkit/ui"
import { Skeleton } from "@playkit/ui"
import { ModelIcon } from "@/components/shared/model-icon"
import { toast } from "sonner"
import {
  Lock,
  Unlock,
  DollarSign,
  Wallet,
  Loader2,
  MessageSquare,
  Image,
  Mic,
  Box,
  ExternalLink,
  CheckCircle,
} from "lucide-react"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@playkit/ui"
import { useTranslations } from "next-intl"

interface ModelUnlockInfo {
  groupId: string
  modelName: string
  modelType: "text" | "image" | "transcription" | "3d"
  description: string | null
  icon: string | null
  isActive: boolean
  requiresUnlock: boolean
  unlockPriceUsd: number | null
  isUnlocked: boolean
  unlockedAt: string | null
  purchasedBy: string | null
  walletCreditUsd: number | null
}

interface UnlockSummary {
  totalModels: number
  freeModels: number
  paidModels: number
  unlockedModels: number
  lockedModels: number
  totalUnlockCost: number
  totalWalletCredit: number
  creditRate: number
}

const MODEL_TYPE_CONFIG = {
  text: { icon: MessageSquare, label: "Text", color: "text-blue-500" },
  image: { icon: Image, label: "Image", color: "text-purple-500" },
  transcription: { icon: Mic, label: "Audio", color: "text-green-500" },
  "3d": { icon: Box, label: "3D", color: "text-orange-500" },
}

interface ModelUnlockSectionProps {
  titleId: string
  titleName: string
}

export function ModelUnlockSection({ titleId, titleName }: ModelUnlockSectionProps) {
  const t = useTranslations("dashboard.modelUnlock")
  const [models, setModels] = useState<ModelUnlockInfo[]>([])
  const [summary, setSummary] = useState<UnlockSummary | null>(null)
  const [loading, setLoading] = useState(true)
  const [purchaseDialogOpen, setPurchaseDialogOpen] = useState(false)
  const [selectedModel, setSelectedModel] = useState<ModelUnlockInfo | null>(null)
  const [purchasing, setPurchasing] = useState(false)

  const fetchUnlockStatus = useCallback(async () => {
    try {
      setLoading(true)
      const response = await fetch(`/api/titles/${titleId}/model-unlocks`)
      if (response.ok) {
        const data = await response.json()
        setModels(data.models || [])
        setSummary(data.summary || null)
      } else {
        console.error("Failed to fetch unlock status")
      }
    } catch (error) {
      console.error("Error fetching unlock status:", error)
    } finally {
      setLoading(false)
    }
  }, [titleId])

  useEffect(() => {
    if (titleId) {
      fetchUnlockStatus()
    }
  }, [titleId, fetchUnlockStatus])

  const handlePurchaseClick = (model: ModelUnlockInfo) => {
    setSelectedModel(model)
    setPurchaseDialogOpen(true)
  }

  const handlePurchase = async () => {
    if (!selectedModel) return

    try {
      setPurchasing(true)
      const response = await fetch(`/api/models/${selectedModel.groupId}/unlock`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ titleId }),
      })

      if (response.ok) {
        const data = await response.json()
        // Redirect to Stripe checkout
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
      setPurchasing(false)
    }
  }

  // Filter to only show paid models
  const paidModels = models.filter((m) => m.requiresUnlock)
  const freeModels = models.filter((m) => !m.requiresUnlock)

  if (loading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Lock className="h-5 w-5" />
            Model Unlocks
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-16 w-full" />
            ))}
          </div>
        </CardContent>
      </Card>
    )
  }

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Lock className="h-5 w-5" />
            Model Unlocks for {titleName}
          </CardTitle>
          <CardDescription>
            Some premium models require a one-time unlock purchase. 80% of the purchase goes to your wallet.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {/* Summary */}
          {summary && paidModels.length > 0 && (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 p-4 bg-muted/50 rounded-lg">
              <div className="text-center">
                <div className="text-2xl font-bold">{summary.paidModels}</div>
                <div className="text-xs text-muted-foreground">Premium Models</div>
              </div>
              <div className="text-center">
                <div className="text-2xl font-bold text-green-600">{summary.unlockedModels}</div>
                <div className="text-xs text-muted-foreground">Unlocked</div>
              </div>
              <div className="text-center">
                <div className="text-2xl font-bold text-amber-600">{summary.lockedModels}</div>
                <div className="text-xs text-muted-foreground">Locked</div>
              </div>
              <div className="text-center">
                <div className="text-2xl font-bold text-blue-600">${summary.totalUnlockCost.toFixed(2)}</div>
                <div className="text-xs text-muted-foreground">Total to Unlock All</div>
              </div>
            </div>
          )}

          {/* Paid Models */}
          {paidModels.length > 0 && (
            <div className="space-y-3">
              <h3 className="text-sm font-medium text-muted-foreground">Premium Models</h3>
              <div className="grid gap-3">
                {paidModels.map((model) => {
                  const TypeIcon = MODEL_TYPE_CONFIG[model.modelType]?.icon || MessageSquare
                  const typeColor = MODEL_TYPE_CONFIG[model.modelType]?.color || "text-gray-500"

                  return (
                    <div
                      key={model.groupId}
                      className={`flex items-center justify-between p-4 border rounded-lg ${
                        model.isUnlocked
                          ? "border-green-500/30 bg-green-50/50 dark:bg-green-950/20"
                          : "border-amber-500/30 bg-amber-50/50 dark:bg-amber-950/20"
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <ModelIcon
                          icon={model.icon}
                          modelName={model.modelName}
                          className="h-8 w-8"
                        />
                        <div>
                          <div className="font-medium flex items-center gap-2">
                            {model.modelName}
                            <Badge variant="outline" className={`text-xs ${typeColor}`}>
                              <TypeIcon className="h-3 w-3 mr-1" />
                              {MODEL_TYPE_CONFIG[model.modelType]?.label}
                            </Badge>
                          </div>
                          {model.description && (
                            <div className="text-xs text-muted-foreground mt-0.5">
                              {model.description}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-3">
                        {model.isUnlocked ? (
                          <div className="flex items-center gap-2 text-green-600">
                            <CheckCircle className="h-5 w-5" />
                            <span className="text-sm font-medium">Unlocked</span>
                          </div>
                        ) : (
                          <>
                            <div className="text-right">
                              <div className="font-bold text-amber-600">
                                ${model.unlockPriceUsd?.toFixed(2)}
                              </div>
                              <div className="text-xs text-muted-foreground">
                                +${model.walletCreditUsd?.toFixed(2)} to wallet
                              </div>
                            </div>
                            <Button
                              size="sm"
                              onClick={() => handlePurchaseClick(model)}
                              className="bg-amber-500 hover:bg-amber-600"
                            >
                              <Unlock className="h-4 w-4 mr-1" />
                              Unlock
                            </Button>
                          </>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )}

          {/* Free Models Summary */}
          {freeModels.length > 0 && (
            <div className="p-4 border rounded-lg bg-muted/30">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Unlock className="h-5 w-5 text-green-500" />
                  <span className="font-medium">Free Models</span>
                </div>
                <Badge variant="secondary" className="text-green-600">
                  {freeModels.length} available
                </Badge>
              </div>
              <p className="text-xs text-muted-foreground mt-1">
                These models are free to use without any unlock purchase.
              </p>
            </div>
          )}

          {/* No paid models */}
          {paidModels.length === 0 && freeModels.length > 0 && (
            <div className="text-center py-8 text-muted-foreground">
              <Unlock className="h-12 w-12 mx-auto mb-3 opacity-50" />
              <p>All models are free to use!</p>
              <p className="text-xs mt-1">No unlock purchases required for this title.</p>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Purchase Confirmation Dialog */}
      <Dialog open={purchaseDialogOpen} onOpenChange={setPurchaseDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Unlock className="h-5 w-5" />
              Unlock Model
            </DialogTitle>
            <DialogDescription>
              Unlock {selectedModel?.modelName} for {titleName}
            </DialogDescription>
          </DialogHeader>

          {selectedModel && (
            <div className="space-y-4 py-4">
              <div className="flex items-center gap-3 p-4 bg-muted rounded-lg">
                <ModelIcon
                  icon={selectedModel.icon}
                  modelName={selectedModel.modelName}
                  className="h-10 w-10"
                />
                <div>
                  <div className="font-medium">{selectedModel.modelName}</div>
                  <div className="text-xs text-muted-foreground">
                    {MODEL_TYPE_CONFIG[selectedModel.modelType]?.label} model
                  </div>
                </div>
              </div>

              <div className="space-y-2 p-4 border rounded-lg">
                <div className="flex justify-between">
                  <span>Unlock Price</span>
                  <span className="font-bold">${selectedModel.unlockPriceUsd?.toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-green-600">
                  <span className="flex items-center gap-1">
                    <Wallet className="h-4 w-4" />
                    Credit to Wallet (80%)
                  </span>
                  <span className="font-bold">+${selectedModel.walletCreditUsd?.toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-muted-foreground text-sm">
                  <span>Platform Fee (20%)</span>
                  <span>
                    ${((selectedModel.unlockPriceUsd || 0) - (selectedModel.walletCreditUsd || 0)).toFixed(2)}
                  </span>
                </div>
              </div>

              <p className="text-xs text-muted-foreground">
                This is a one-time purchase. Once unlocked, you can use this model in your title
                without additional unlock fees. The 80% wallet credit can be used for API usage costs.
              </p>
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={() => setPurchaseDialogOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={handlePurchase}
              disabled={purchasing}
              className="bg-amber-500 hover:bg-amber-600"
            >
              {purchasing ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Processing...
                </>
              ) : (
                <>
                  <ExternalLink className="h-4 w-4 mr-2" />
                  Proceed to Payment
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}

