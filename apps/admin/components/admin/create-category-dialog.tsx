"use client"

import { useState, useEffect } from "react"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@playkit/ui"
import { Button } from "@playkit/ui"
import { Input } from "@playkit/ui"
import { Label } from "@playkit/ui"
import { Textarea } from "@playkit/ui"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@playkit/ui"
import { Switch } from "@playkit/ui"
import { toast } from "sonner"
import { TicketCategory } from "@playkit/db"

interface CreateCategoryDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  category?: TicketCategory | null // 用于编辑模式
  onSuccess: () => void
}

const ICON_OPTIONS = [
  { value: 'HelpCircle', label: '帮助圆圈', icon: '❓' },
  { value: 'Wrench', label: '扳手', icon: '🔧' },
  { value: 'CreditCard', label: '信用卡', icon: '💳' },
  { value: 'Lightbulb', label: '灯泡', icon: '💡' },
  { value: 'Bug', label: '错误', icon: '🐛' },
  { value: 'User', label: '用户', icon: '👤' },
  { value: 'Settings', label: '设置', icon: '⚙️' },
  { value: 'Shield', label: '盾牌', icon: '🛡️' },
  { value: 'Star', label: '星星', icon: '⭐' },
  { value: 'Tag', label: '标签', icon: '🏷️' },
  { value: 'AlertTriangle', label: '警告', icon: '⚠️' },
  { value: 'CheckCircle', label: '检查', icon: '✅' }
]

const COLOR_OPTIONS = [
  { value: '#3B82F6', label: '蓝色', preview: 'bg-blue-500' },
  { value: '#EF4444', label: '红色', preview: 'bg-red-500' },
  { value: '#F59E0B', label: '橙色', preview: 'bg-amber-500' },
  { value: '#10B981', label: '绿色', preview: 'bg-emerald-500' },
  { value: '#8B5CF6', label: '紫色', preview: 'bg-violet-500' },
  { value: '#EC4899', label: '粉色', preview: 'bg-pink-500' },
  { value: '#06B6D4', label: '青色', preview: 'bg-cyan-500' },
  { value: '#84CC16', label: '草绿', preview: 'bg-lime-500' }
]

export function CreateCategoryDialog({ 
  open, 
  onOpenChange, 
  category, 
  onSuccess 
}: CreateCategoryDialogProps) {
  const [loading, setLoading] = useState(false)
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    icon: 'Tag',
    color: '#3B82F6',
    sort_order: 999,
    is_active: true
  })

  const isEdit = !!category

  useEffect(() => {
    if (category && open) {
      setFormData({
        name: category.name,
        description: category.description || '',
        icon: category.icon || 'Tag',
        color: category.color || '#3B82F6',
        sort_order: category.sort_order || 999,
        is_active: category.is_active !== false
      })
    } else if (!category && open) {
      setFormData({
        name: '',
        description: '',
        icon: 'Tag',
        color: '#3B82F6',
        sort_order: 999,
        is_active: true
      })
    }
  }, [category, open])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    
    if (!formData.name.trim() || !formData.description.trim()) {
      toast.error("请填写完整信息")
      return
    }

    setLoading(true)
    try {
      const url = isEdit 
        ? `/api/admin/support/categories/${category!.id}`
        : '/api/admin/support/categories'
      
      const method = isEdit ? 'PUT' : 'POST'
      
      const response = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData)
      })

      if (response.ok) {
        const data = await response.json()
        toast.success(data.message)
        onSuccess()
        onOpenChange(false)
      } else {
        const error = await response.json()
        toast.error(error.error || `${isEdit ? '更新' : '创建'}分类失败`)
      }
    } catch (error) {
      console.error("Failed to save category:", error)
      toast.error(`${isEdit ? '更新' : '创建'}分类失败`)
    } finally {
      setLoading(false)
    }
  }

  const selectedIcon = ICON_OPTIONS.find(opt => opt.value === formData.icon)
  const selectedColor = COLOR_OPTIONS.find(opt => opt.value === formData.color)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {isEdit ? '编辑分类' : '创建分类'}
          </DialogTitle>
          <DialogDescription>
            {isEdit ? '修改工单分类信息' : '创建新的工单分类。支持使用"--"创建子分类，如"技术--SDK"'}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="name">分类ID *</Label>
              <Input
                id="name"
                placeholder="例如：technical 或 technical--sdk"
                value={formData.name}
                onChange={(e) => setFormData(prev => ({ 
                  ...prev, 
                  name: e.target.value.toLowerCase().replace(/[^a-z0-9_\-]/g, '') 
                }))}
                disabled={isEdit} // 编辑时不能修改ID
                required
              />
              <p className="text-xs text-gray-500">
                支持"--"创建子分类。只能包含小写字母、数字、下划线和短横线
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="description">显示名称 *</Label>
              <Input
                id="description"
                placeholder="例如：技术支持"
                value={formData.description}
                onChange={(e) => setFormData(prev => ({ ...prev, description: e.target.value }))}
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>图标</Label>
              <Select 
                value={formData.icon} 
                onValueChange={(value) => setFormData(prev => ({ ...prev, icon: value }))}
              >
                <SelectTrigger>
                  <SelectValue>
                    <div className="flex items-center space-x-2">
                      <span>{selectedIcon?.icon || '🏷️'}</span>
                      <span>{selectedIcon?.label || '标签'}</span>
                    </div>
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {ICON_OPTIONS.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      <div className="flex items-center space-x-2">
                        <span>{option.icon}</span>
                        <span>{option.label}</span>
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>颜色</Label>
              <Select 
                value={formData.color} 
                onValueChange={(value) => setFormData(prev => ({ ...prev, color: value }))}
              >
                <SelectTrigger>
                  <SelectValue>
                    <div className="flex items-center space-x-2">
                      <div className={`w-4 h-4 rounded-full ${selectedColor?.preview || 'bg-blue-500'}`} />
                      <span>{selectedColor?.label || '蓝色'}</span>
                    </div>
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {COLOR_OPTIONS.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      <div className="flex items-center space-x-2">
                        <div className={`w-4 h-4 rounded-full ${option.preview}`} />
                        <span>{option.label}</span>
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="sort_order">排序</Label>
              <Input
                id="sort_order"
                type="number"
                min="0"
                max="999"
                value={formData.sort_order}
                onChange={(e) => setFormData(prev => ({ 
                  ...prev, 
                  sort_order: parseInt(e.target.value) || 999 
                }))}
              />
              <p className="text-xs text-gray-500">
                数字越小越靠前显示
              </p>
            </div>

            <div className="space-y-2 flex flex-col justify-center">
              <div className="flex items-center space-x-2">
                <Switch
                  id="is_active"
                  checked={formData.is_active}
                  onCheckedChange={(checked) => setFormData(prev => ({ ...prev, is_active: checked }))}
                />
                <Label htmlFor="is_active">启用分类</Label>
              </div>
              <p className="text-xs text-gray-500">
                禁用后用户无法选择此分类
              </p>
            </div>
          </div>

          <DialogFooter>
            <Button 
              type="button" 
              variant="outline" 
              onClick={() => onOpenChange(false)}
              disabled={loading}
            >
              取消
            </Button>
            <Button type="submit" disabled={loading}>
              {loading ? '保存中...' : (isEdit ? '更新' : '创建')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}