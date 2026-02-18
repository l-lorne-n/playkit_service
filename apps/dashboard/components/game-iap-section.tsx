"use client"

import { useState, useEffect, useCallback } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@playkit/ui"
import { Button } from "@playkit/ui"
import { Input } from "@playkit/ui"
import { Label } from "@playkit/ui"
import { Alert, AlertDescription } from "@playkit/ui"
import { Skeleton } from "@playkit/ui"
import { Switch } from "@playkit/ui"
import { Badge } from "@playkit/ui"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@playkit/ui"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@playkit/ui"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@playkit/ui"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@playkit/ui"
import { toast } from "sonner"
import { useTranslations } from "next-intl"
import { ShoppingCart, Loader2, Info, Plus, Pencil, Trash2, Package, GripVertical, CreditCard, Coins } from "lucide-react"
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent,
} from "@dnd-kit/core"
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable"
import { CSS } from "@dnd-kit/utilities"
import { I18nInput } from "@playkit/ui"
import { type I18nValue, getLocalizedText, stringifyI18nValue, parseI18nValue } from "@/lib/i18n-utils"
import { useLocale } from "next-intl"

interface Game {
  id: string
  name: string
  is_suspended: boolean
  is_hosted: boolean
  billing_to?: 'player' | 'developer'
  billing_mode?: 'on_demand' | 'iap' | 'free'
  channel_type?: string | null  // 'standalone' or channel name
}

interface IapProduct {
  id: string
  game_id: string
  sku: string
  name: string
  description: string | null
  price_usd: number
  recharge_rate: number        // Per-product conversion rate (0-1)
  credits_amount: number
  display_amount: number
  platform_product_id: string | null
  is_active: boolean
  sort_order: number
  created_at: string
  updated_at: string
}

interface GameIapSectionProps {
  game: Game
}

interface ProductFormData {
  sku: string
  name: I18nValue
  description: I18nValue
  price_usd: string
  recharge_rate: string  // Per-product conversion rate (only for non-standalone games)
  platform_product_id: string
  is_active: boolean
}

const defaultFormData: ProductFormData = {
  sku: "",
  name: {},
  description: {},
  price_usd: "",
  recharge_rate: "0.65",  // Default 65% for channel games
  platform_product_id: "",
  is_active: true
}

// Sortable table row component
interface SortableRowProps {
  product: IapProduct
  isGameModifiable: boolean
  isStandalone: boolean  // Whether this is a standalone game (no recharge_rate shown)
  onToggleActive: (product: IapProduct) => void
  onEdit: (product: IapProduct) => void
  onDelete: (productId: string) => void
  t: (key: string) => string
  locale: string
}

function SortableRow({ product, isGameModifiable, isStandalone, onToggleActive, onEdit, onDelete, t, locale }: SortableRowProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: product.id })

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  }

  return (
    <TableRow ref={setNodeRef} style={style} className={isDragging ? "bg-muted" : ""}>
      {isGameModifiable && (
        <TableCell className="w-8">
          <button
            {...attributes}
            {...listeners}
            className="cursor-grab active:cursor-grabbing p-1 hover:bg-muted rounded"
          >
            <GripVertical className="h-4 w-4 text-muted-foreground" />
          </button>
        </TableCell>
      )}
      <TableCell className="font-mono text-sm">{product.sku}</TableCell>
      <TableCell>{getLocalizedText(product.name, locale)}</TableCell>
      <TableCell className="text-right">${product.price_usd.toFixed(2)}</TableCell>
      {/* Only show recharge_rate column for non-standalone games */}
      {!isStandalone && (
        <TableCell className="text-right">{(product.recharge_rate * 100).toFixed(0)}%</TableCell>
      )}
      <TableCell className="text-right">{Math.round(product.display_amount)}</TableCell>
      <TableCell className="text-center">
        {isGameModifiable ? (
          <Switch
            checked={product.is_active}
            onCheckedChange={() => onToggleActive(product)}
          />
        ) : (
          <Badge variant={product.is_active ? "default" : "secondary"}>
            {product.is_active ? t("active") : t("inactive")}
          </Badge>
        )}
      </TableCell>
      {isGameModifiable && (
        <TableCell className="text-right">
          <div className="flex items-center justify-end gap-2">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => onEdit(product)}
            >
              <Pencil className="h-4 w-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => onDelete(product.id)}
            >
              <Trash2 className="h-4 w-4 text-destructive" />
            </Button>
          </div>
        </TableCell>
      )}
    </TableRow>
  )
}

export function GameIapSection({ game }: GameIapSectionProps) {
  const t = useTranslations("dashboard.iapProducts")
  const locale = useLocale()

  const [products, setProducts] = useState<IapProduct[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  // Dialog state
  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const [editingProduct, setEditingProduct] = useState<IapProduct | null>(null)
  const [formData, setFormData] = useState<ProductFormData>(defaultFormData)

  // Delete confirmation state
  const [deleteProductId, setDeleteProductId] = useState<string | null>(null)
  const [deleting, setDeleting] = useState(false)

  const isGameModifiable = !game.is_suspended && !game.is_hosted
  const isStandalone = !game.channel_type || game.channel_type === 'standalone'

  // Drag and drop sensors
  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  )

  // Handle drag end for reordering
  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event

    if (!over || active.id === over.id) return

    const oldIndex = products.findIndex(p => p.id === active.id)
    const newIndex = products.findIndex(p => p.id === over.id)

    if (oldIndex === -1 || newIndex === -1) return

    // Optimistically update UI
    const newProducts = arrayMove(products, oldIndex, newIndex)
    setProducts(newProducts)

    // Build order map: productId -> new sort_order
    const orderMap: Record<string, number> = {}
    newProducts.forEach((product, index) => {
      orderMap[product.id] = index
    })

    // Persist to server
    try {
      const response = await fetch(`/api/games/${game.id}/iap-products`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ order: orderMap })
      })

      if (!response.ok) {
        throw new Error('Failed to save order')
      }

      const data = await response.json()
      setProducts(data.products || newProducts)
    } catch (error) {
      console.error('Failed to save order:', error)
      toast.error(t("reorderFailed"))
      // Revert on error
      fetchProducts()
    }
  }

  // Fetch products
  const fetchProducts = useCallback(async () => {
    setLoading(true)
    try {
      const response = await fetch(`/api/games/${game.id}/iap-products`)
      if (response.ok) {
        const data = await response.json()
        setProducts(data.products || [])
      } else {
        throw new Error('Failed to fetch')
      }
    } catch (error) {
      console.error('Failed to fetch IAP products:', error)
      toast.error(t("fetchFailed"))
    } finally {
      setLoading(false)
    }
  }, [game.id, t])

  useEffect(() => {
    fetchProducts()
  }, [fetchProducts])

  const openCreateDialog = () => {
    setEditingProduct(null)
    setFormData(defaultFormData)
    setIsDialogOpen(true)
  }

  const openEditDialog = (product: IapProduct) => {
    setEditingProduct(product)
    setFormData({
      sku: product.sku,
      name: parseI18nValue(product.name) || {},
      description: parseI18nValue(product.description) || {},
      price_usd: product.price_usd.toString(),
      recharge_rate: product.recharge_rate.toString(),
      platform_product_id: product.platform_product_id || "",
      is_active: product.is_active
    })
    setIsDialogOpen(true)
  }

  const handleSave = async () => {
    // Validate
    if (!formData.sku.trim()) {
      toast.error("SKU is required")
      return
    }

    if (!/^[a-z0-9_.]+$/.test(formData.sku)) {
      toast.error(t("skuHelp"))
      return
    }

    // Check if at least one language has a name
    const hasName = Object.values(formData.name).some(v => v?.trim())
    if (!hasName) {
      toast.error("Name is required (at least one language)")
      return
    }

    const priceUsd = parseFloat(formData.price_usd)
    if (isNaN(priceUsd) || priceUsd <= 0) {
      toast.error("Price must be a positive number")
      return
    }

    // Validate recharge_rate (only for non-standalone games)
    let rechargeRate: number | undefined = undefined
    if (!isStandalone) {
      rechargeRate = parseFloat(formData.recharge_rate)
      if (isNaN(rechargeRate) || rechargeRate < 0 || rechargeRate > 1) {
        toast.error(t("rechargeRateError"))
        return
      }
    }

    setSaving(true)
    try {
      const body: Record<string, unknown> = {
        sku: formData.sku.trim(),
        name: stringifyI18nValue(formData.name),
        description: Object.values(formData.description).some(v => v?.trim())
          ? stringifyI18nValue(formData.description)
          : null,
        price_usd: priceUsd,
        platform_product_id: formData.platform_product_id.trim() || null,
        is_active: formData.is_active
      }

      // Include recharge_rate only for non-standalone games
      if (!isStandalone && rechargeRate !== undefined) {
        body.recharge_rate = rechargeRate
      }

      let response
      if (editingProduct) {
        response = await fetch(`/api/games/${game.id}/iap-products/${editingProduct.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body)
        })
      } else {
        response = await fetch(`/api/games/${game.id}/iap-products`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body)
        })
      }

      if (!response.ok) {
        const data = await response.json()
        throw new Error(data.error || 'Failed to save')
      }

      toast.success(editingProduct ? t("updateSuccess") : t("createSuccess"))
      setIsDialogOpen(false)
      fetchProducts()
    } catch (error: any) {
      toast.error(error.message || (editingProduct ? t("updateFailed") : t("createFailed")))
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async () => {
    if (!deleteProductId) return

    setDeleting(true)
    try {
      const response = await fetch(`/api/games/${game.id}/iap-products/${deleteProductId}`, {
        method: 'DELETE'
      })

      if (!response.ok) {
        const data = await response.json()
        throw new Error(data.error || 'Failed to delete')
      }

      toast.success(t("deleteSuccess"))
      setDeleteProductId(null)
      fetchProducts()
    } catch (error: any) {
      toast.error(error.message || t("deleteFailed"))
    } finally {
      setDeleting(false)
    }
  }

  const handleToggleActive = async (product: IapProduct) => {
    try {
      const response = await fetch(`/api/games/${game.id}/iap-products/${product.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ is_active: !product.is_active })
      })

      if (!response.ok) {
        throw new Error('Failed to update')
      }

      fetchProducts()
    } catch (error) {
      toast.error(t("updateFailed"))
    }
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <Card>
          <CardHeader>
            <Skeleton className="h-6 w-32" />
            <Skeleton className="h-4 w-64 mt-2" />
          </CardHeader>
          <CardContent className="space-y-4">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </CardContent>
        </Card>
      </div>
    )
  }

  const activeBillingTo = game.billing_to || 'player'

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="pb-3 lg:pb-4">
          <CardTitle className="text-base lg:text-lg flex items-center gap-2">
            <ShoppingCart className="h-5 w-5" />
            {t("title")}
          </CardTitle>
          <CardDescription className="text-sm lg:text-base">
            {t("description")}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {/* Billing Mode Tabs */}
          <Tabs defaultValue={activeBillingTo} className="w-full">
            <TabsList className="grid w-full grid-cols-2 mb-6">
              <TabsTrigger value="player" className="flex items-center gap-2">
                <CreditCard className="h-4 w-4" />
                {t("payPerUseTab")}
                {activeBillingTo === 'player' && (
                  <Badge variant="default" className="text-xs ml-1">{t("active")}</Badge>
                )}
              </TabsTrigger>
              <TabsTrigger value="developer" className="flex items-center gap-2">
                <Coins className="h-4 w-4" />
                {t("iapModeTab")}
                {activeBillingTo === 'developer' && (
                  <Badge variant="default" className="text-xs ml-1">{t("active")}</Badge>
                )}
              </TabsTrigger>
            </TabsList>

            {/* Pay-per-use Mode Content - IAP Products for wallet recharge */}
            <TabsContent value="player" className="space-y-6">
              <div className="flex items-center justify-end">
                {isGameModifiable && (
                  <Button onClick={openCreateDialog} size="sm">
                    <Plus className="h-4 w-4 mr-2" />
                    {t("addProduct")}
                  </Button>
                )}
              </div>

              {products.length === 0 ? (
                <div className="text-center py-12">
                  <Package className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
                  <h3 className="text-lg font-medium mb-2">{t("noProducts")}</h3>
                  <p className="text-sm text-muted-foreground mb-4">{t("noProductsDesc")}</p>
                  {isGameModifiable && (
                    <Button onClick={openCreateDialog}>
                      <Plus className="h-4 w-4 mr-2" />
                      {t("addProduct")}
                    </Button>
                  )}
                </div>
              ) : (
                <DndContext
                  sensors={sensors}
                  collisionDetection={closestCenter}
                  onDragEnd={handleDragEnd}
                >
                  <div className="rounded-md border">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          {isGameModifiable && <TableHead className="w-8"></TableHead>}
                          <TableHead>{t("sku")}</TableHead>
                          <TableHead>{t("name")}</TableHead>
                          <TableHead className="text-right">{t("priceUsd")}</TableHead>
                          {/* Only show recharge rate column for non-standalone games */}
                          {!isStandalone && <TableHead className="text-right">{t("rechargeRate")}</TableHead>}
                          <TableHead className="text-right">{t("displayAmount")}</TableHead>
                          <TableHead className="text-center">Status</TableHead>
                          {isGameModifiable && <TableHead className="text-right">{t("actions")}</TableHead>}
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        <SortableContext
                          items={products.map(p => p.id)}
                          strategy={verticalListSortingStrategy}
                        >
                          {products.map((product) => (
                            <SortableRow
                              key={product.id}
                              product={product}
                              isGameModifiable={isGameModifiable}
                              isStandalone={isStandalone}
                              onToggleActive={handleToggleActive}
                              onEdit={openEditDialog}
                              onDelete={setDeleteProductId}
                              t={t}
                              locale={locale}
                            />
                          ))}
                        </SortableContext>
                      </TableBody>
                    </Table>
                  </div>
                </DndContext>
              )}

              {!isGameModifiable && (
                <Alert className="mt-4">
                  <Info className="h-4 w-4" />
                  <AlertDescription>
                    {game.is_suspended ? t("gameSuspended") : t("gameHosted")}
                  </AlertDescription>
                </Alert>
              )}
            </TabsContent>

            {/* IAP Mode Content - Coming Soon */}
            <TabsContent value="developer" className="space-y-6">
              <div className="text-center py-12">
                <Coins className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
                <h3 className="text-lg font-medium mb-2">{t("iapModeProductsTitle")}</h3>
                <p className="text-sm text-muted-foreground mb-4">{t("iapModeProductsDesc")}</p>
                <Badge variant="outline">{t("comingSoon")}</Badge>
              </div>
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>

      {/* Create/Edit Dialog */}
      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="sm:max-w-[500px]">
          <DialogHeader>
            <DialogTitle>
              {editingProduct ? t("editProduct") : t("addProduct")}
            </DialogTitle>
            <DialogDescription>
              {t("description")}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="sku">{t("sku")}</Label>
              <Input
                id="sku"
                value={formData.sku}
                onChange={(e) => setFormData({ ...formData, sku: e.target.value.toLowerCase() })}
                placeholder={t("skuPlaceholder")}
                disabled={!!editingProduct}
              />
              <p className="text-xs text-muted-foreground">{t("skuHelp")}</p>
            </div>

            <div className="space-y-2">
              <I18nInput
                id="name"
                label={t("name")}
                value={formData.name}
                onChange={(value) => setFormData({ ...formData, name: value })}
              />
            </div>

            <div className="space-y-2">
              <I18nInput
                id="description"
                label={t("description")}
                value={formData.description}
                onChange={(value) => setFormData({ ...formData, description: value })}
                multiline
                rows={2}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="price_usd">{t("priceUsd")}</Label>
              <Input
                id="price_usd"
                type="number"
                min="0.01"
                step="0.01"
                value={formData.price_usd}
                onChange={(e) => setFormData({ ...formData, price_usd: e.target.value })}
                placeholder="0.99"
              />
            </div>

            {/* Recharge rate - only for non-standalone games (channel revenue sharing) */}
            {!isStandalone && (
              <div className="space-y-2">
                <Label htmlFor="recharge_rate">{t("rechargeRate")}</Label>
                <div className="flex items-center gap-2">
                  <Input
                    id="recharge_rate"
                    type="number"
                    min="0"
                    max="1"
                    step="0.01"
                    value={formData.recharge_rate}
                    onChange={(e) => setFormData({ ...formData, recharge_rate: e.target.value })}
                    placeholder="0.65"
                    className="w-24"
                  />
                  <span className="text-sm text-muted-foreground">
                    ({((parseFloat(formData.recharge_rate) || 0) * 100).toFixed(0)}%)
                  </span>
                </div>
                <p className="text-xs text-muted-foreground">{t("rechargeRateHelp")}</p>
                {/* Preview calculation */}
                {formData.price_usd && formData.recharge_rate && (
                  <div className="bg-muted/50 rounded-lg p-3 space-y-1 text-sm">
                    <p className="font-medium">{t("preview")}</p>
                    <p>
                      ${parseFloat(formData.price_usd).toFixed(2)} × {parseFloat(formData.recharge_rate).toFixed(2)} = ${(parseFloat(formData.price_usd) * parseFloat(formData.recharge_rate)).toFixed(2)} {t("credited")}
                    </p>
                  </div>
                )}
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="platform_product_id">{t("platformProductId")}</Label>
              <Input
                id="platform_product_id"
                value={formData.platform_product_id}
                onChange={(e) => setFormData({ ...formData, platform_product_id: e.target.value })}
                placeholder={t("platformProductIdPlaceholder")}
              />
              <p className="text-xs text-muted-foreground">{t("platformProductIdHelp")}</p>
            </div>

            <div className="flex items-center space-x-2">
              <Switch
                id="is_active"
                checked={formData.is_active}
                onCheckedChange={(checked) => setFormData({ ...formData, is_active: checked })}
              />
              <Label htmlFor="is_active">{formData.is_active ? t("active") : t("inactive")}</Label>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setIsDialogOpen(false)}>
              {t("cancel")}
            </Button>
            <Button onClick={handleSave} disabled={saving}>
              {saving ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  {t("saving")}
                </>
              ) : (
                t("save")
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={!!deleteProductId} onOpenChange={() => setDeleteProductId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("delete")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("confirmDelete")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("cancel")}</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              disabled={deleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleting ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  {t("delete")}
                </>
              ) : (
                t("delete")
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
