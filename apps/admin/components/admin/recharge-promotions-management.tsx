"use client"

import { useState, useEffect } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@playkit/ui"
import { Button } from "@playkit/ui"
import { Badge } from "@playkit/ui"
import { Input } from "@playkit/ui"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@playkit/ui"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@playkit/ui"
import { Label } from "@playkit/ui"
import { Switch } from "@playkit/ui"
import { I18nInput } from "@playkit/ui"
import { type I18nValue, stringifyI18nValue, migrateToI18n, getLocalizedText } from "@/lib/i18n-utils"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@playkit/ui"
import {
  Tag,
  Plus,
  Edit,
  Trash2,
  RefreshCw,
  Eye,
  Percent,
  Calendar,
} from "lucide-react"
import { toast } from "sonner"
import { formatDbDate, formatDbTimestamp } from "@/lib/date-utils"

interface RechargePromotion {
  id: string
  name: string
  display_name: string
  description: string | null
  promotion_type: 'first_recharge' | 'cumulative' | 'time_limited'
  discount_rate: number | null
  discount_amount: number | null
  max_discount: number | null
  min_amount: number | null
  is_active: boolean
  valid_from: string | null
  valid_until: string | null
  metadata: any
  created_at: string
  updated_at: string
}

interface PromotionClaim {
  id: string
  promotion_id: string
  user_id: string
  original_amount: number
  discount_amount: number
  final_amount: number
  claimed_at: string
  promotion?: {
    display_name: string
    promotion_type: string
  }
}

export function RechargePromotionsManagement() {
  const [promotions, setPromotions] = useState<RechargePromotion[]>([])
  const [claims, setClaims] = useState<PromotionClaim[]>([])
  const [loading, setLoading] = useState(true)
  const [showCreateDialog, setShowCreateDialog] = useState(false)
  const [editingPromotion, setEditingPromotion] = useState<RechargePromotion | null>(null)
  const [showClaimsDialog, setShowClaimsDialog] = useState(false)

  // Form state for creating/editing promotions
  const [formData, setFormData] = useState<{
    name: string
    display_name: I18nValue
    description: I18nValue
    promotion_type: 'first_recharge' | 'cumulative' | 'time_limited'
    discount_rate: string
    discount_amount: string
    max_discount: string
    min_amount: string
    is_active: boolean
    valid_from: string
    valid_until: string
  }>({
    name: '',
    display_name: {} as I18nValue,
    description: {} as I18nValue,
    promotion_type: 'first_recharge',
    discount_rate: '',
    discount_amount: '',
    max_discount: '',
    min_amount: '',
    is_active: true,
    valid_from: '',
    valid_until: '',
  })

  // 辅助函数：将空字符串或0转换为null，避免违反数据库约束
  const parsePositiveFloat = (value: string): number | null => {
    if (!value || value.trim() === '') return null
    const parsed = parseFloat(value)
    return parsed > 0 ? parsed : null
  }

  useEffect(() => {
    fetchPromotions()
  }, [])

  const fetchPromotions = async () => {
    try {
      const response = await fetch('/api/admin/recharge-promotions')
      if (response.ok) {
        const data = await response.json()
        setPromotions(data.promotions || [])
      } else {
        throw new Error('Failed to fetch promotions')
      }
    } catch (error) {
      console.error('Error fetching promotions:', error)
      toast.error("获取失败", { description: "无法加载充值活动" })
    } finally {
      setLoading(false)
    }
  }

  const fetchClaims = async () => {
    try {
      const response = await fetch('/api/admin/recharge-promotions/claims')
      if (response.ok) {
        const data = await response.json()
        setClaims(data.claims || [])
      }
    } catch (error) {
      console.error('Error fetching claims:', error)
    }
  }

  const handleCreatePromotion = async () => {
    // 验证必填字段
    const displayNameText = typeof formData.display_name === 'object'
      ? getLocalizedText(formData.display_name, 'zh-CN')
      : formData.display_name
    if (!formData.name || !displayNameText || !formData.promotion_type) {
      toast.error("请填写必填字段", { description: "名称、显示名称和活动类型不能为空" })
      return
    }

    // 验证至少有一种优惠方式
    if (!formData.discount_rate && !formData.discount_amount) {
      toast.error("请设置优惠", { description: "折扣率和固定优惠金额至少需要设置一个" })
      return
    }

    try {
      const payload = {
        name: formData.name,
        display_name: typeof formData.display_name === 'object'
          ? stringifyI18nValue(formData.display_name)
          : formData.display_name,
        description: typeof formData.description === 'object'
          ? stringifyI18nValue(formData.description)
          : (formData.description || null),
        promotion_type: formData.promotion_type,
        discount_rate: formData.discount_rate ? parseFloat(formData.discount_rate) : null,
        discount_amount: formData.discount_amount ? parseFloat(formData.discount_amount) : null,
        max_discount: parsePositiveFloat(formData.max_discount),
        min_amount: parsePositiveFloat(formData.min_amount),
        is_active: formData.is_active,
        valid_from: formData.valid_from || null,
        valid_until: formData.valid_until || null,
      }

      const response = await fetch('/api/admin/recharge-promotions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })

      if (response.ok) {
        toast.success("创建成功", { description: "充值活动已创建" })
        setShowCreateDialog(false)
        resetForm()
        fetchPromotions()
      } else {
        const error = await response.json()
        throw new Error(error.error || 'Failed to create promotion')
      }
    } catch (error) {
      console.error('Error creating promotion:', error)
      toast.error("创建失败", { description: error instanceof Error ? error.message : "无法创建充值活动" })
    }
  }

  const handleUpdatePromotion = async () => {
    if (!editingPromotion) return

    try {
      const payload = {
        name: formData.name,
        display_name: typeof formData.display_name === 'object'
          ? stringifyI18nValue(formData.display_name)
          : formData.display_name,
        description: typeof formData.description === 'object'
          ? stringifyI18nValue(formData.description)
          : (formData.description || null),
        promotion_type: formData.promotion_type,
        discount_rate: formData.discount_rate ? parseFloat(formData.discount_rate) : null,
        discount_amount: formData.discount_amount ? parseFloat(formData.discount_amount) : null,
        max_discount: parsePositiveFloat(formData.max_discount),
        min_amount: parsePositiveFloat(formData.min_amount),
        is_active: formData.is_active,
        valid_from: formData.valid_from || null,
        valid_until: formData.valid_until || null,
      }

      const response = await fetch(`/api/admin/recharge-promotions/${editingPromotion.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })

      if (response.ok) {
        toast.success("更新成功", { description: "充值活动已更新" })
        setEditingPromotion(null)
        resetForm()
        fetchPromotions()
      } else {
        throw new Error('Failed to update promotion')
      }
    } catch (error) {
      console.error('Error updating promotion:', error)
      toast.error("更新失败", { description: "无法更新充值活动" })
    }
  }

  const handleDeletePromotion = async (id: string) => {
    if (!confirm('确定要删除此充值活动吗？')) return

    try {
      const response = await fetch(`/api/admin/recharge-promotions/${id}`, {
        method: 'DELETE',
      })

      if (response.ok) {
        toast.success("删除成功", { description: "充值活动已删除" })
        fetchPromotions()
      } else {
        throw new Error('Failed to delete promotion')
      }
    } catch (error) {
      console.error('Error deleting promotion:', error)
      toast.error("删除失败", { description: "无法删除充值活动" })
    }
  }

  const handleToggleActive = async (id: string, isActive: boolean) => {
    try {
      const response = await fetch(`/api/admin/recharge-promotions/${id}/toggle`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ is_active: isActive }),
      })

      if (response.ok) {
        toast.success(isActive ? "已启用" : "已停用", {
          description: `充值活动已${isActive ? '启用' : '停用'}`,
        })
        fetchPromotions()
      } else {
        throw new Error('Failed to toggle promotion')
      }
    } catch (error) {
      console.error('Error toggling promotion:', error)
      toast.error("操作失败", { description: "无法更新活动状态" })
    }
  }

  const resetForm = () => {
    setFormData({
      name: '',
      display_name: {},
      description: {},
      promotion_type: 'first_recharge',
      discount_rate: '',
      discount_amount: '',
      max_discount: '',
      min_amount: '',
      is_active: true,
      valid_from: '',
      valid_until: '',
    })
  }

  const openEditDialog = (promotion: RechargePromotion) => {
    setEditingPromotion(promotion)
    setFormData({
      name: promotion.name,
      display_name: migrateToI18n(promotion.display_name),
      description: migrateToI18n(promotion.description),
      promotion_type: promotion.promotion_type,
      discount_rate: promotion.discount_rate?.toString() || '',
      discount_amount: promotion.discount_amount?.toString() || '',
      max_discount: promotion.max_discount?.toString() || '',
      min_amount: promotion.min_amount?.toString() || '',
      is_active: promotion.is_active,
      valid_from: promotion.valid_from ? new Date(promotion.valid_from).toISOString().split('T')[0] : '',
      valid_until: promotion.valid_until ? new Date(promotion.valid_until).toISOString().split('T')[0] : '',
    })
  }

  const getPromotionTypeBadge = (type: string) => {
    const badges = {
      first_recharge: <Badge variant="default">首充优惠</Badge>,
      cumulative: <Badge variant="secondary">累充优惠（未实现）</Badge>,
      time_limited: <Badge variant="outline">限时优惠</Badge>,
    }
    return badges[type as keyof typeof badges] || <Badge>{type}</Badge>
  }

  const getDiscountDisplay = (promotion: RechargePromotion) => {
    if (promotion.discount_rate) {
      // discount_rate 是最终价格的比率
      // 0.8 = 8折 = 80% 的价格 = 20% off
      const discountRate = Number(promotion.discount_rate)
      const discountPercent = ((1 - discountRate) * 100).toFixed(0)
      return `${discountPercent}% off (${(discountRate * 10).toFixed(1)}折)`
    }
    if (promotion.discount_amount) {
      return `减¥${Number(promotion.discount_amount).toFixed(2)}`
    }
    return '-'
  }

  return (
    <div className="space-y-6">
      {/* Stats Overview */}
      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">活跃活动</CardTitle>
            <Tag className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {promotions.filter(p => p.is_active).length}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">总活动数</CardTitle>
            <Percent className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{promotions.length}</div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">使用记录</CardTitle>
            <Eye className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                fetchClaims()
                setShowClaimsDialog(true)
              }}
            >
              查看记录
            </Button>
          </CardContent>
        </Card>
      </div>

      {/* Promotions Table */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle>充值活动管理</CardTitle>
              <CardDescription>配置和管理充值优惠活动</CardDescription>
            </div>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={fetchPromotions}
              >
                <RefreshCw className="h-4 w-4 mr-2" />
                刷新
              </Button>
              <Dialog open={showCreateDialog} onOpenChange={setShowCreateDialog}>
                <DialogTrigger asChild>
                  <Button size="sm" onClick={resetForm}>
                    <Plus className="h-4 w-4 mr-2" />
                    创建活动
                  </Button>
                </DialogTrigger>
                <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
                  <DialogHeader>
                    <DialogTitle>创建充值活动</DialogTitle>
                    <DialogDescription>
                      配置新的充值优惠活动
                    </DialogDescription>
                  </DialogHeader>
                  <PromotionForm
                    formData={formData}
                    setFormData={setFormData}
                    onSubmit={handleCreatePromotion}
                    submitLabel="创建活动"
                  />
                </DialogContent>
              </Dialog>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex justify-center p-8">
              <RefreshCw className="h-8 w-8 animate-spin text-muted-foreground" />
            </div>
          ) : promotions.length === 0 ? (
            <div className="text-center p-8 text-muted-foreground">
              暂无充值活动
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>活动名称</TableHead>
                  <TableHead>类型</TableHead>
                  <TableHead>优惠</TableHead>
                  <TableHead>最大优惠</TableHead>
                  <TableHead>最小充值</TableHead>
                  <TableHead>状态</TableHead>
                  <TableHead>有效期</TableHead>
                  <TableHead className="text-right">操作</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {promotions.map((promotion) => (
                  <TableRow key={promotion.id}>
                    <TableCell>
                      <div>
                        <div className="font-medium">{promotion.display_name}</div>
                        <div className="text-xs text-muted-foreground">{promotion.name}</div>
                        {promotion.description && (
                          <div className="text-xs text-muted-foreground mt-1">
                            {promotion.description}
                          </div>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>{getPromotionTypeBadge(promotion.promotion_type)}</TableCell>
                    <TableCell className="font-medium">
                      {getDiscountDisplay(promotion)}
                    </TableCell>
                    <TableCell>
                      {promotion.max_discount ? `¥${Number(promotion.max_discount).toFixed(2)}` : '无限制'}
                    </TableCell>
                    <TableCell>
                      {promotion.min_amount ? `¥${Number(promotion.min_amount).toFixed(2)}` : '无限制'}
                    </TableCell>
                    <TableCell>
                      <Switch
                        checked={promotion.is_active}
                        onCheckedChange={(checked) => handleToggleActive(promotion.id, checked)}
                      />
                    </TableCell>
                    <TableCell className="text-xs">
                      {promotion.valid_from && (
                        <div>从: {formatDbDate(promotion.valid_from)}</div>
                      )}
                      {promotion.valid_until && (
                        <div>至: {formatDbDate(promotion.valid_until)}</div>
                      )}
                      {!promotion.valid_from && !promotion.valid_until && '永久有效'}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-2">
                        <Dialog>
                          <DialogTrigger asChild>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => openEditDialog(promotion)}
                            >
                              <Edit className="h-4 w-4" />
                            </Button>
                          </DialogTrigger>
                          <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
                            <DialogHeader>
                              <DialogTitle>编辑充值活动</DialogTitle>
                              <DialogDescription>
                                修改充值优惠活动配置
                              </DialogDescription>
                            </DialogHeader>
                            <PromotionForm
                              formData={formData}
                              setFormData={setFormData}
                              onSubmit={handleUpdatePromotion}
                              submitLabel="更新活动"
                            />
                          </DialogContent>
                        </Dialog>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleDeletePromotion(promotion.id)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Claims Dialog */}
      <Dialog open={showClaimsDialog} onOpenChange={setShowClaimsDialog}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>充值活动使用记录</DialogTitle>
            <DialogDescription>
              查看所有用户使用充值活动的历史记录
            </DialogDescription>
          </DialogHeader>
          <div className="mt-4">
            {claims.length === 0 ? (
              <div className="text-center p-8 text-muted-foreground">
                暂无使用记录
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>用户ID</TableHead>
                    <TableHead>活动</TableHead>
                    <TableHead>原价</TableHead>
                    <TableHead>优惠</TableHead>
                    <TableHead>实付</TableHead>
                    <TableHead>使用时间</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {claims.map((claim) => (
                    <TableRow key={claim.id}>
                      <TableCell className="font-mono text-xs">
                        {claim.user_id}
                      </TableCell>
                      <TableCell>
                        {claim.promotion?.display_name || '-'}
                      </TableCell>
                      <TableCell>¥{claim.original_amount}</TableCell>
                      <TableCell className="text-green-600 font-medium">
                        -¥{claim.discount_amount}
                      </TableCell>
                      <TableCell className="font-medium">
                        ¥{claim.final_amount}
                      </TableCell>
                      <TableCell className="text-xs">
                        {formatDbTimestamp(claim.claimed_at)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}

interface PromotionFormProps {
  formData: any
  setFormData: (data: any) => void
  onSubmit: () => void
  submitLabel: string
}

function PromotionForm({ formData, setFormData, onSubmit, submitLabel }: PromotionFormProps) {
  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="name">活动标识 *</Label>
        <Input
          id="name"
          value={formData.name}
          onChange={(e) => setFormData({ ...formData, name: e.target.value })}
          placeholder="first_recharge_discount"
        />
      </div>

      <I18nInput
        label="显示名称 *"
        id="display_name"
        value={formData.display_name}
        onChange={(value) => setFormData({ ...formData, display_name: value })}
      />

      <I18nInput
        label="活动描述"
        id="description"
        value={formData.description}
        onChange={(value) => setFormData({ ...formData, description: value })}
        multiline
        rows={3}
      />

      <div className="space-y-2">
        <Label htmlFor="promotion_type">活动类型 *</Label>
        <Select
          value={formData.promotion_type}
          onValueChange={(value) => setFormData({ ...formData, promotion_type: value })}
        >
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="first_recharge">首充优惠</SelectItem>
            <SelectItem value="cumulative" disabled>累充优惠（未实现）</SelectItem>
            <SelectItem value="time_limited">限时优惠</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label htmlFor="discount_rate">折扣率 (0-1)</Label>
          <Input
            id="discount_rate"
            type="number"
            step="0.01"
            min="0"
            max="1"
            value={formData.discount_rate}
            onChange={(e) => setFormData({ ...formData, discount_rate: e.target.value })}
            placeholder="0.75 = 7.5折"
          />
          <p className="text-xs text-muted-foreground">
            例如：0.75 = 7.5折（实付75%）
          </p>
        </div>
        <div className="space-y-2">
          <Label htmlFor="discount_amount">固定优惠金额</Label>
          <Input
            id="discount_amount"
            type="number"
            step="0.01"
            min="0"
            value={formData.discount_amount}
            onChange={(e) => setFormData({ ...formData, discount_amount: e.target.value })}
            placeholder="20.00"
          />
          <p className="text-xs text-muted-foreground">
            折扣率和固定金额至少填一个
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label htmlFor="max_discount">最大优惠金额</Label>
          <Input
            id="max_discount"
            type="number"
            step="0.01"
            min="0"
            value={formData.max_discount}
            onChange={(e) => setFormData({ ...formData, max_discount: e.target.value })}
            placeholder="100.00"
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="min_amount">最小充值金额</Label>
          <Input
            id="min_amount"
            type="number"
            step="0.01"
            min="0"
            value={formData.min_amount}
            onChange={(e) => setFormData({ ...formData, min_amount: e.target.value })}
            placeholder="10.00"
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label htmlFor="valid_from">有效期开始</Label>
          <Input
            id="valid_from"
            type="date"
            value={formData.valid_from}
            onChange={(e) => setFormData({ ...formData, valid_from: e.target.value })}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="valid_until">有效期结束</Label>
          <Input
            id="valid_until"
            type="date"
            value={formData.valid_until}
            onChange={(e) => setFormData({ ...formData, valid_until: e.target.value })}
          />
        </div>
      </div>

      <div className="flex items-center space-x-2">
        <Switch
          id="is_active"
          checked={formData.is_active}
          onCheckedChange={(checked) => setFormData({ ...formData, is_active: checked })}
        />
        <Label htmlFor="is_active">启用活动</Label>
      </div>

      <div className="flex justify-end gap-2 pt-4">
        <Button type="button" onClick={onSubmit}>
          {submitLabel}
        </Button>
      </div>
    </div>
  )
}
