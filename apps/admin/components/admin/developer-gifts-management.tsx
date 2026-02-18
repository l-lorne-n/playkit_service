"use client"

import { useState, useEffect } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@playkit/ui"
import { Button } from "@playkit/ui"
import { Badge } from "@playkit/ui"
import { Input } from "@playkit/ui"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@playkit/ui"
import { Checkbox } from "@playkit/ui"
import { UserSearchDialog } from "@/components/shared/user-search-dialog"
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
  Gift,
  Plus,
  Edit,
  Trash2,
  RefreshCw,
  Eye,
  Users,
  Calendar,
  DollarSign,
  Copy,
} from "lucide-react"
import { toast } from "sonner"
import { formatDbDate, formatDbTimestamp } from "@/lib/date-utils"

interface DeveloperGiftType {
  id: string
  name: string
  display_name: string
  description: string | null
  gift_type: 'balance' | 'credits' | 'features'
  amount: number
  auto_claim: boolean
  is_active: boolean
  claim_condition: any
  metadata: any
  created_at: string
  updated_at: string
}

interface DeveloperGiftClaim {
  id: string
  user_id: string
  gift_type_id: string
  amount_claimed: number
  status: 'claimed' | 'processed' | 'failed'
  claimed_at: string
  processed_at: string | null
}

interface GiftClaimWithDetails extends DeveloperGiftClaim {
  gift_type: DeveloperGiftType
  user_email?: string
}

export function DeveloperGiftsManagement() {
  const [giftTypes, setGiftTypes] = useState<DeveloperGiftType[]>([])
  const [giftClaims, setGiftClaims] = useState<GiftClaimWithDetails[]>([])
  const [loading, setLoading] = useState(true)
  const [showCreateDialog, setShowCreateDialog] = useState(false)
  const [editingGift, setEditingGift] = useState<DeveloperGiftType | null>(null)
  const [showClaimsDialog, setShowClaimsDialog] = useState(false)
  
  // Form state for creating/editing gifts
  const [formData, setFormData] = useState<{
    name: string
    display_name: I18nValue
    description: I18nValue
    gift_type: 'balance' | 'credits' | 'features'
    amount: string
    auto_claim: boolean
    is_active: boolean
    min_account_age: string
    valid_from: string
    valid_until: string
    targeted_user_id: string
    targeted_user_name: string
    maximum_claims: string
  }>({
    name: '',
    display_name: {} as I18nValue,
    description: {} as I18nValue,
    gift_type: 'balance',
    amount: '',
    auto_claim: false,
    is_active: true,
    // Claim conditions
    min_account_age: '',
    valid_from: '',
    valid_until: '',
    targeted_user_id: '',
    targeted_user_name: '', // 用于显示选中用户的名称
    maximum_claims: '',
  })

  useEffect(() => {
    fetchGiftTypes()
    fetchGiftClaims()
  }, [])

  const fetchGiftTypes = async () => {
    try {
      const response = await fetch('/api/admin/gifts/types')
      if (response.ok) {
        const data = await response.json()
        setGiftTypes(data.giftTypes || [])
      } else {
        throw new Error('Failed to fetch gift types')
      }
    } catch (error) {
      console.error('Error fetching gift types:', error)
      toast.error("无法加载礼物类型")
    }
  }

  const fetchGiftClaims = async () => {
    try {
      const response = await fetch('/api/admin/gifts/claims')
      if (response.ok) {
        const data = await response.json()
        setGiftClaims(data.claims || [])
      } else {
        throw new Error('Failed to fetch gift claims')
      }
    } catch (error) {
      console.error('Error fetching gift claims:', error)
      toast.error("无法加载领取记录")
    } finally {
      setLoading(false)
    }
  }

  const handleCreateGift = async () => {
    // 验证必填字段
    const displayNameText = typeof formData.display_name === 'object'
      ? getLocalizedText(formData.display_name, 'zh-CN')
      : formData.display_name
    if (!formData.name || !displayNameText || !formData.gift_type) {
      toast.error("名称、显示名称和礼物类型不能为空")
      return
    }

    try {
      // Build claim conditions object
      const claimConditions: any = {}
      if (formData.min_account_age) {
        claimConditions.min_account_age = parseInt(formData.min_account_age)
      }
      if (formData.valid_from) {
        claimConditions.valid_from = formData.valid_from
      }
      if (formData.valid_until) {
        claimConditions.valid_until = formData.valid_until
      }
      if (formData.targeted_user_id) {
        claimConditions.targeted_user_id = formData.targeted_user_id
      }
      if (formData.maximum_claims) {
        claimConditions.maximum_claims = parseInt(formData.maximum_claims)
      }

      const displayName = typeof formData.display_name === 'object'
        ? stringifyI18nValue(formData.display_name)
        : formData.display_name
      const description = typeof formData.description === 'object'
        ? stringifyI18nValue(formData.description)
        : (formData.description || null)

      console.log('Creating gift with data:', {
        name: formData.name,
        display_name: displayName,
        description: description,
        gift_type: formData.gift_type,
        amount: parseFloat(formData.amount) || 0,
        auto_claim: formData.auto_claim,
        is_active: formData.is_active,
        claim_condition: claimConditions,
      })

      const response = await fetch('/api/admin/gifts/types', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: formData.name,
          display_name: displayName,
          description: description,
          gift_type: formData.gift_type,
          amount: parseFloat(formData.amount) || 0,
          auto_claim: formData.auto_claim,
          is_active: formData.is_active,
          claim_condition: claimConditions,
        }),
      })

      const data = await response.json()
      console.log('Create response:', { status: response.status, data })
      
      if (response.ok && data.success) {
        toast.success(data.message || "礼物类型已创建")
        setShowCreateDialog(false)
        resetForm()
        fetchGiftTypes()
      } else {
        throw new Error(data.error || data.message || '创建失败')
      }
    } catch (error) {
      console.error('Error creating gift type:', error)
      toast.error(error instanceof Error ? error.message : "无法创建礼物类型")
    }
  }

  const handleEditGift = async () => {
    if (!editingGift) return

    try {
      // Build claim conditions object
      const claimConditions: any = {}
      if (formData.min_account_age) {
        claimConditions.min_account_age = parseInt(formData.min_account_age)
      }
      if (formData.valid_from) {
        claimConditions.valid_from = formData.valid_from
      }
      if (formData.valid_until) {
        claimConditions.valid_until = formData.valid_until
      }
      if (formData.targeted_user_id) {
        claimConditions.targeted_user_id = formData.targeted_user_id
      }
      if (formData.maximum_claims) {
        claimConditions.maximum_claims = parseInt(formData.maximum_claims)
      }

      const displayName = typeof formData.display_name === 'object'
        ? stringifyI18nValue(formData.display_name)
        : formData.display_name
      const description = typeof formData.description === 'object'
        ? stringifyI18nValue(formData.description)
        : (formData.description || null)

      const response = await fetch(`/api/admin/gifts/types/${editingGift.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: formData.name,
          display_name: displayName,
          description: description,
          gift_type: formData.gift_type,
          amount: parseFloat(formData.amount) || 0,
          auto_claim: formData.auto_claim,
          is_active: formData.is_active,
          claim_condition: claimConditions,
        }),
      })

      const data = await response.json()
      
      if (data.success) {
        toast.success("礼物类型已更新")
        setEditingGift(null)
        resetForm()
        fetchGiftTypes()
      } else {
        throw new Error(data.message || 'Failed to update gift type')
      }
    } catch (error) {
      console.error('Error updating gift type:', error)
      toast.error("无法更新礼物类型")
    }
  }

  const handleDeleteGift = async (giftId: string) => {
    if (!confirm('确定要删除这个礼物类型吗？这将影响所有相关的领取记录。')) {
      return
    }

    try {
      const response = await fetch(`/api/admin/gifts/types/${giftId}`, {
        method: 'DELETE',
      })

      const data = await response.json()
      
      if (data.success) {
        toast.success("礼物类型已删除")
        fetchGiftTypes()
      } else {
        throw new Error(data.message || 'Failed to delete gift type')
      }
    } catch (error) {
      console.error('Error deleting gift type:', error)
      toast.error("无法删除礼物类型")
    }
  }

  const resetForm = () => {
    setFormData({
      name: '',
      display_name: {},
      description: {},
      gift_type: 'balance',
      amount: '',
      auto_claim: false,
      is_active: true,
      min_account_age: '',
      valid_from: '',
      valid_until: '',
      targeted_user_id: '',
      targeted_user_name: '',
      maximum_claims: '',
    })
  }

  const openEditDialog = (gift: DeveloperGiftType) => {
    setEditingGift(gift)
    const conditions = gift.claim_condition || {}

    setFormData({
      name: gift.name,
      display_name: migrateToI18n(gift.display_name),
      description: migrateToI18n(gift.description),
      gift_type: gift.gift_type,
      amount: gift.amount.toString(),
      auto_claim: gift.auto_claim,
      is_active: gift.is_active,
      min_account_age: conditions.min_account_age?.toString() || '',
      valid_from: conditions.valid_from || '',
      valid_until: conditions.valid_until || '',
      targeted_user_id: conditions.targeted_user_id || '',
      targeted_user_name: '', // 编辑时不显示用户名，需要重新搜索
      maximum_claims: conditions.maximum_claims?.toString() || '',
    })
  }

  const openCopyDialog = (gift: DeveloperGiftType) => {
    const conditions = gift.claim_condition || {}

    setFormData({
      name: `${gift.name}_copy`,
      display_name: migrateToI18n(gift.display_name),
      description: migrateToI18n(gift.description),
      gift_type: gift.gift_type,
      amount: gift.amount.toString(),
      auto_claim: gift.auto_claim,
      is_active: gift.is_active,
      min_account_age: conditions.min_account_age?.toString() || '',
      valid_from: conditions.valid_from || '',
      valid_until: conditions.valid_until || '',
      targeted_user_id: conditions.targeted_user_id || '',
      targeted_user_name: '',
      maximum_claims: conditions.maximum_claims?.toString() || '',
    })
    setShowCreateDialog(true)
  }

  const getGiftTypeColor = (type: string) => {
    switch (type) {
      case 'balance': return 'bg-green-100 text-green-800'
      case 'credits': return 'bg-blue-100 text-blue-800'
      case 'features': return 'bg-sky-100 text-sky-800'
      default: return 'bg-gray-100 text-gray-800'
    }
  }

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'claimed': return 'bg-yellow-100 text-yellow-800'
      case 'processed': return 'bg-green-100 text-green-800'
      case 'failed': return 'bg-red-100 text-red-800'
      default: return 'bg-gray-100 text-gray-800'
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-8">
        <RefreshCw className="h-6 w-6 animate-spin text-gray-400" />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-lg font-semibold text-gray-900">礼物管理</h3>
          <p className="text-sm text-gray-600">管理系统中的礼物类型和用户领取记录</p>
        </div>
        <div className="flex items-center space-x-3">
          <Button
            variant="outline"
            onClick={() => setShowClaimsDialog(true)}
            className="flex items-center space-x-2"
          >
            <Eye className="w-4 h-4" />
            <span>查看领取记录</span>
          </Button>
          <Button
            onClick={() => setShowCreateDialog(true)}
            className="flex items-center space-x-2"
          >
            <Plus className="w-4 h-4" />
            <span>创建礼物</span>
          </Button>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center space-x-3">
              <div className="p-2 bg-blue-100 rounded-lg">
                <Gift className="w-5 h-5 text-blue-600" />
              </div>
              <div>
                <p className="text-sm font-medium text-gray-600">礼物类型</p>
                <p className="text-2xl font-bold text-blue-600">{giftTypes.length}</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center space-x-3">
              <div className="p-2 bg-green-100 rounded-lg">
                <Users className="w-5 h-5 text-green-600" />
              </div>
              <div>
                <p className="text-sm font-medium text-gray-600">总领取数</p>
                <p className="text-2xl font-bold text-green-600">{giftClaims.length}</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center space-x-3">
              <div className="p-2 bg-yellow-100 rounded-lg">
                <Calendar className="w-5 h-5 text-yellow-600" />
              </div>
              <div>
                <p className="text-sm font-medium text-gray-600">待处理</p>
                <p className="text-2xl font-bold text-yellow-600">
                  {giftClaims.filter(c => c.status === 'claimed').length}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center space-x-3">
              <div className="p-2 bg-sky-100 rounded-lg">
                <DollarSign className="w-5 h-5 text-sky-600" />
              </div>
              <div>
                <p className="text-sm font-medium text-gray-600">已发放金额</p>
                <p className="text-2xl font-bold text-sky-600">
                  ¥{(giftClaims
                    .filter(c => c.status === 'processed')
                    .reduce((sum, c) => sum + Number(c.amount_claimed || 0), 0) || 0)
                    .toFixed(2)}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Gift Types Table */}
      <Card>
        <CardHeader>
          <CardTitle>礼物类型</CardTitle>
          <CardDescription>管理系统中的所有礼物类型</CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>名称</TableHead>
                <TableHead>类型</TableHead>
                <TableHead>金额/数量</TableHead>
                <TableHead>状态</TableHead>
                <TableHead>自动领取</TableHead>
                <TableHead>创建时间</TableHead>
                <TableHead>操作</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {giftTypes.map((gift) => (
                <TableRow key={gift.id}>
                  <TableCell>
                    <div>
                      <div className="font-medium">{gift.display_name}</div>
                      <div className="text-sm text-gray-500">{gift.name}</div>
                      {gift.description && (
                        <div className="text-xs text-gray-400 mt-1">{gift.description}</div>
                      )}
                    </div>
                  </TableCell>
                  <TableCell>
                    <Badge className={getGiftTypeColor(gift.gift_type)}>
                      {gift.gift_type === 'balance' ? '余额' : 
                       gift.gift_type === 'credits' ? '积分' : '功能'}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    {gift.gift_type === 'balance' ? `¥${Number(gift.amount || 0).toFixed(2)}` : gift.amount}
                  </TableCell>
                  <TableCell>
                    <Badge variant={gift.is_active ? "default" : "secondary"}>
                      {gift.is_active ? '启用' : '禁用'}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <Badge variant={gift.auto_claim ? "default" : "outline"}>
                      {gift.auto_claim ? '是' : '否'}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    {formatDbDate(gift.created_at, 'zh-CN')}
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center space-x-2">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => openEditDialog(gift)}
                        title="编辑"
                      >
                        <Edit className="w-4 h-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => openCopyDialog(gift)}
                        title="复制"
                      >
                        <Copy className="w-4 h-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleDeleteGift(gift.id)}
                        className="text-red-600 hover:text-red-700 hover:bg-red-50"
                        title="删除"
                      >
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Create/Edit Gift Dialog */}
      <Dialog open={showCreateDialog || !!editingGift} onOpenChange={(open) => {
        if (!open) {
          setShowCreateDialog(false)
          setEditingGift(null)
          resetForm()
        }
      }}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {editingGift ? '编辑礼物类型' : '创建礼物类型'}
            </DialogTitle>
            <DialogDescription>
              {editingGift ? '修改礼物类型的配置' : '创建一个新的礼物类型'}
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-6">
            {/* 基本信息 */}
            <div className="space-y-2">
              <Label htmlFor="name">内部名称</Label>
              <Input
                id="name"
                value={formData.name}
                onChange={(e) => setFormData(prev => ({ ...prev, name: e.target.value }))}
                placeholder="welcome_gift"
              />
            </div>

            <I18nInput
              label="显示名称"
              id="display_name"
              value={formData.display_name}
              onChange={(value) => setFormData(prev => ({ ...prev, display_name: value }))}
            />

            <I18nInput
              label="描述"
              id="description"
              value={formData.description}
              onChange={(value) => setFormData(prev => ({ ...prev, description: value }))}
              multiline
              rows={2}
            />

            <div className="grid grid-cols-3 gap-4">
              <div className="space-y-2">
                <Label htmlFor="gift_type">礼物类型</Label>
                <Select
                  value={formData.gift_type}
                  onValueChange={(value: any) => setFormData(prev => ({ ...prev, gift_type: value }))}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="balance">余额</SelectItem>
                    <SelectItem value="credits">积分</SelectItem>
                    <SelectItem value="features">功能</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="amount">金额/数量</Label>
                <Input
                  id="amount"
                  type="number"
                  step="0.01"
                  value={formData.amount}
                  onChange={(e) => setFormData(prev => ({ ...prev, amount: e.target.value }))}
                  placeholder="20.00"
                />
              </div>

              <div className="space-y-2">
                <Label className="block">选项</Label>
                <div className="flex items-center space-x-4 h-10">
                  <div className="flex items-center space-x-2">
                    <Switch
                      id="auto_claim"
                      checked={formData.auto_claim}
                      onCheckedChange={(checked) => setFormData(prev => ({ ...prev, auto_claim: checked }))}
                    />
                    <Label htmlFor="auto_claim" className="text-sm">自动领取</Label>
                  </div>

                  <div className="flex items-center space-x-2">
                    <Switch
                      id="is_active"
                      checked={formData.is_active}
                      onCheckedChange={(checked) => setFormData(prev => ({ ...prev, is_active: checked }))}
                    />
                    <Label htmlFor="is_active" className="text-sm">启用</Label>
                  </div>
                </div>
              </div>
            </div>

            {/* Claim Conditions Section */}
            <div className="border-t pt-4">
              <h4 className="text-sm font-medium text-gray-900 mb-4">领取条件 (可选)</h4>
              

              {/* Time and Age Constraints */}
              <div className="grid grid-cols-3 gap-4 mb-4">
                <div className="space-y-2">
                  <Label htmlFor="min_account_age">最小账户年龄 (天)</Label>
                  <Input
                    id="min_account_age"
                    type="number"
                    value={formData.min_account_age}
                    onChange={(e) => setFormData(prev => ({ ...prev, min_account_age: e.target.value }))}
                    placeholder="7"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="valid_from">生效时间</Label>
                  <Input
                    id="valid_from"
                    type="datetime-local"
                    value={formData.valid_from}
                    onChange={(e) => setFormData(prev => ({ ...prev, valid_from: e.target.value }))}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="valid_until">过期时间</Label>
                  <Input
                    id="valid_until"
                    type="datetime-local"
                    value={formData.valid_until}
                    onChange={(e) => setFormData(prev => ({ ...prev, valid_until: e.target.value }))}
                  />
                </div>
              </div>

              {/* User Targeting and Limits */}
              <div className="grid grid-cols-2 gap-4 mb-4">
                <div className="space-y-2">
                  <Label>指定用户 (个人专享)</Label>
                  <div className="flex space-x-2">
                    {formData.targeted_user_id ? (
                      <div className="flex-1 p-2 bg-green-50 border border-green-200 rounded-md flex items-center justify-between">
                        <span className="text-sm text-green-800">
                          {formData.targeted_user_name || `用户: ${formData.targeted_user_id.slice(0, 12)}...`}
                        </span>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setFormData(prev => ({ ...prev, targeted_user_id: '', targeted_user_name: '' }))}
                          className="h-6 w-6 p-0 text-green-600 hover:text-green-700"
                        >
                          ×
                        </Button>
                      </div>
                    ) : (
                      <div className="flex-1">
                        <UserSearchDialog
                          onUserSelected={(user) => {
                            setFormData(prev => ({ 
                              ...prev, 
                              targeted_user_id: user.id,
                              targeted_user_name: user.fullName 
                            }))
                          }}
                          title="选择目标用户"
                          description="搜索并选择要专门赠送礼品的用户"
                        >
                          <Button variant="outline" className="w-full">
                            选择用户
                          </Button>
                        </UserSearchDialog>
                      </div>
                    )}
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="maximum_claims">限制总领取数量</Label>
                  <Input
                    id="maximum_claims"
                    type="number"
                    value={formData.maximum_claims}
                    onChange={(e) => setFormData(prev => ({ ...prev, maximum_claims: e.target.value }))}
                    placeholder="100"
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="flex justify-end space-x-3 pt-4">
            <Button variant="outline" onClick={() => {
              setShowCreateDialog(false)
              setEditingGift(null)
              resetForm()
            }}>
              取消
            </Button>
            <Button onClick={editingGift ? handleEditGift : handleCreateGift}>
              {editingGift ? '更新' : '创建'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Claims Dialog */}
      <Dialog open={showClaimsDialog} onOpenChange={setShowClaimsDialog}>
        <DialogContent className="max-w-4xl">
          <DialogHeader>
            <DialogTitle>礼物领取记录</DialogTitle>
            <DialogDescription>查看所有用户的礼物领取记录</DialogDescription>
          </DialogHeader>
          
          <div className="max-h-96 overflow-y-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>用户</TableHead>
                  <TableHead>礼物</TableHead>
                  <TableHead>金额</TableHead>
                  <TableHead>状态</TableHead>
                  <TableHead>领取时间</TableHead>
                  <TableHead>处理时间</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {giftClaims.map((claim) => (
                  <TableRow key={claim.id}>
                    <TableCell>
                      <div className="text-sm">
                        <div>{claim.user_email || claim.user_id.slice(0, 8)}...</div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div>
                        <div className="font-medium">{claim.gift_type?.display_name}</div>
                        <Badge className={getGiftTypeColor(claim.gift_type?.gift_type || '')}>
                          {claim.gift_type?.gift_type === 'balance' ? '余额' : 
                           claim.gift_type?.gift_type === 'credits' ? '积分' : '功能'}
                        </Badge>
                      </div>
                    </TableCell>
                    <TableCell>
                      {claim.gift_type?.gift_type === 'balance' 
                        ? `¥${Number(claim.amount_claimed || 0).toFixed(2)}` 
                        : claim.amount_claimed}
                    </TableCell>
                    <TableCell>
                      <Badge className={getStatusColor(claim.status)}>
                        {claim.status === 'claimed' ? '已领取' :
                         claim.status === 'processed' ? '已处理' : '失败'}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      {formatDbTimestamp(claim.claimed_at, 'zh-CN')}
                    </TableCell>
                    <TableCell>
                      {claim.processed_at 
                        ? formatDbTimestamp(claim.processed_at, 'zh-CN')
                        : '-'}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}