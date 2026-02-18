"use client"

import { useState, useEffect } from "react"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@playkit/ui"
import { Button } from "@playkit/ui"
import { Input } from "@playkit/ui"
import { Label } from "@playkit/ui"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@playkit/ui"
import { Badge } from "@playkit/ui"
import { Avatar, AvatarFallback, AvatarImage } from "@playkit/ui"
import { Separator } from "@playkit/ui"
import { User, Mail, Trash2, Plus, Search } from "lucide-react"
import { toast } from "sonner"
import { TicketCategory, CategoryMaintainer } from "@playkit/db"
import { formatDbDate } from "@/lib/date-utils"

interface CategoryMaintainerDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  categoryId: string
  categories: TicketCategory[]
  onSuccess: () => void
}

export function CategoryMaintainerDialog({ 
  open, 
  onOpenChange, 
  categoryId, 
  categories,
  onSuccess 
}: CategoryMaintainerDialogProps) {
  const [selectedCategoryId, setSelectedCategoryId] = useState(categoryId)
  const [maintainers, setMaintainers] = useState<CategoryMaintainer[]>([])
  const [newMaintainerEmail, setNewMaintainerEmail] = useState("")
  const [newMaintainerName, setNewMaintainerName] = useState("")
  const [loading, setLoading] = useState(false)
  const [addingMaintainer, setAddingMaintainer] = useState(false)

  useEffect(() => {
    if (open) {
      setSelectedCategoryId(categoryId || categories[0]?.id || "")
    }
  }, [open, categoryId, categories])

  useEffect(() => {
    if (selectedCategoryId) {
      loadMaintainers()
    }
  }, [selectedCategoryId])

  const loadMaintainers = async () => {
    if (!selectedCategoryId) return
    
    setLoading(true)
    try {
      const response = await fetch(`/api/admin/support/categories/${selectedCategoryId}/maintainers`)
      if (response.ok) {
        const data = await response.json()
        setMaintainers(data.maintainers || [])
      }
    } catch (error) {
      console.error("Failed to load maintainers:", error)
    } finally {
      setLoading(false)
    }
  }

  const handleAddMaintainer = async () => {
    if (!selectedCategoryId || !newMaintainerEmail.trim()) {
      toast.error("请选择分类并输入邮箱地址")
      return
    }

    setAddingMaintainer(true)
    try {
      const response = await fetch(`/api/admin/support/categories/${selectedCategoryId}/maintainers`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userEmail: newMaintainerEmail.trim(),
          userName: newMaintainerName.trim() || null
        })
      })

      if (response.ok) {
        toast.success("负责人添加成功")
        setNewMaintainerEmail("")
        setNewMaintainerName("")
        loadMaintainers()
        onSuccess()
      } else {
        const error = await response.json()
        toast.error(error.error || "添加失败")
      }
    } catch (error) {
      console.error("Failed to add maintainer:", error)
      toast.error("添加失败")
    } finally {
      setAddingMaintainer(false)
    }
  }

  const handleRemoveMaintainer = async (maintainerId: string) => {
    if (!selectedCategoryId) return

    try {
      const response = await fetch(`/api/admin/support/categories/${selectedCategoryId}/maintainers/${maintainerId}`, {
        method: 'DELETE'
      })

      if (response.ok) {
        toast.success("负责人移除成功")
        loadMaintainers()
        onSuccess()
      } else {
        const error = await response.json()
        toast.error(error.error || "移除失败")
      }
    } catch (error) {
      console.error("Failed to remove maintainer:", error)
      toast.error("移除失败")
    }
  }

  const selectedCategory = categories.find(c => c.id === selectedCategoryId)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>管理分类负责人</DialogTitle>
          <DialogDescription>
            为工单分类指定负责人，工单会自动发送给所有负责人
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6">
          {/* 选择分类 */}
          <div>
            <Label>选择分类</Label>
            <Select value={selectedCategoryId} onValueChange={setSelectedCategoryId}>
              <SelectTrigger>
                <SelectValue placeholder="选择要管理的分类" />
              </SelectTrigger>
              <SelectContent>
                {categories.map((category) => (
                  <SelectItem key={category.id} value={category.id}>
                    <div className="flex items-center space-x-2">
                      <span>{category.name}</span>
                      {category.description && (
                        <span className="text-sm text-gray-500">- {category.description}</span>
                      )}
                    </div>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {selectedCategoryId && (
            <>
              {/* 添加新负责人 */}
              <div className="space-y-4 p-4 border rounded-lg bg-gray-50">
                <h4 className="font-medium text-gray-900">添加负责人</h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <Label htmlFor="email">邮箱地址 *</Label>
                    <Input
                      id="email"
                      type="email"
                      placeholder="user@example.com"
                      value={newMaintainerEmail}
                      onChange={(e) => setNewMaintainerEmail(e.target.value)}
                    />
                  </div>
                  <div>
                    <Label htmlFor="name">姓名 (可选)</Label>
                    <Input
                      id="name"
                      placeholder="负责人姓名"
                      value={newMaintainerName}
                      onChange={(e) => setNewMaintainerName(e.target.value)}
                    />
                  </div>
                </div>
                <Button
                  onClick={handleAddMaintainer}
                  disabled={!newMaintainerEmail.trim() || addingMaintainer}
                >
                  <Plus className="h-4 w-4 mr-2" />
                  {addingMaintainer ? "添加中..." : "添加负责人"}
                </Button>
              </div>

              <Separator />

              {/* 当前负责人列表 */}
              <div>
                <div className="flex items-center justify-between mb-4">
                  <h4 className="font-medium text-gray-900">
                    当前负责人 ({maintainers.length})
                  </h4>
                  {selectedCategory && (
                    <Badge variant="outline">
                      {selectedCategory.name}
                    </Badge>
                  )}
                </div>

                {loading ? (
                  <div className="text-center py-8">
                    <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-blue-600 mx-auto"></div>
                  </div>
                ) : maintainers.length === 0 ? (
                  <div className="text-center py-8 text-gray-500">
                    <User className="h-12 w-12 mx-auto mb-2 opacity-50" />
                    <p>该分类暂无负责人</p>
                    <p className="text-sm text-gray-400 mt-1">
                      添加负责人后，工单将自动发送给他们
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {maintainers.map((maintainer) => (
                      <div 
                        key={maintainer.id}
                        className="flex items-center justify-between p-3 border rounded-lg hover:bg-gray-50"
                      >
                        <div className="flex items-center space-x-3">
                          <Avatar>
                            <AvatarFallback>
                              {maintainer.user_name?.charAt(0) || maintainer.user_email.charAt(0).toUpperCase()}
                            </AvatarFallback>
                          </Avatar>
                          <div>
                            <div className="font-medium text-gray-900">
                              {maintainer.user_name || maintainer.user_email}
                            </div>
                            {maintainer.user_name && (
                              <div className="text-sm text-gray-500 flex items-center">
                                <Mail className="h-3 w-3 mr-1" />
                                {maintainer.user_email}
                              </div>
                            )}
                            <div className="text-xs text-gray-400">
                              添加于 {formatDbDate(maintainer.created_at, 'zh-CN')}
                            </div>
                          </div>
                        </div>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleRemoveMaintainer(maintainer.id)}
                          className="text-red-600 hover:text-red-700"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            关闭
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}