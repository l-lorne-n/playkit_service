"use client"

import { useState, useEffect } from "react"
import { Button } from "@playkit/ui"
import { Card, CardContent } from "@playkit/ui"
import { Badge } from "@playkit/ui"
import { Plus, RefreshCw, Edit2, Trash2, Power, Bell, AlertTriangle, Info } from "lucide-react"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@playkit/ui"
import { Label } from "@playkit/ui"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@playkit/ui"
import { toast } from "sonner"
import { NotificationConditionsEditor, NotificationConditions } from "./notification-conditions-editor"
import { I18nInput } from "@playkit/ui"
import { type I18nValue, stringifyI18nValue, migrateToI18n, getLocalizedText } from "@/lib/i18n-utils"
import { formatDbTimestamp } from "@/lib/date-utils"

interface SystemNotification {
  id: string
  title: string
  message: string
  type: 'info' | 'warning' | 'error'
  is_active: boolean
  conditions: any
  created_at: string
}

export function NotificationsManagement() {
  const [notifications, setNotifications] = useState<SystemNotification[]>([])
  const [loading, setLoading] = useState(true)
  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const [editingNotification, setEditingNotification] = useState<SystemNotification | null>(null)
  const [formData, setFormData] = useState({
    title: {} as I18nValue,
    message: {} as I18nValue,
    type: "info" as 'info' | 'warning' | 'error',
    conditions: {} as NotificationConditions,
    isActive: true
  })

  const fetchNotifications = async () => {
    try {
      setLoading(true)
      const response = await fetch("/api/admin/notifications")
      if (response.ok) {
        const data = await response.json()
        setNotifications(data.notifications)
      }
    } catch (error) {
      console.error("Error fetching notifications:", error)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchNotifications()
  }, [])

  const handleSave = async () => {
    const payload = {
      title: typeof formData.title === 'object' ? stringifyI18nValue(formData.title) : formData.title,
      message: typeof formData.message === 'object' ? stringifyI18nValue(formData.message) : formData.message,
      type: formData.type,
      conditions: formData.conditions,
      isActive: formData.isActive
    }

    try {
      const url = editingNotification
        ? `/api/admin/notifications/${editingNotification.id}`
        : "/api/admin/notifications"

      const response = await fetch(url, {
        method: editingNotification ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      })

      if (response.ok) {
        toast.success(editingNotification ? "通知已更新" : "通知已创建")
        setIsDialogOpen(false)
        fetchNotifications()
        resetForm()
      }
    } catch (error) {
      toast.error("操作失败")
    }
  }

  const handleDelete = async (id: string) => {
    if (!confirm("确定要删除这条通知吗？")) return

    try {
      const response = await fetch(`/api/admin/notifications/${id}`, { method: "DELETE" })
      if (response.ok) {
        toast.success("通知已删除")
        fetchNotifications()
      }
    } catch (error) {
      toast.error("删除失败")
    }
  }

  const handleToggleStatus = async (id: string) => {
    try {
      const response = await fetch(`/api/admin/notifications/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "toggle" })
      })

      if (response.ok) {
        toast.success("状态已更新")
        fetchNotifications()
      }
    } catch (error) {
      toast.error("操作失败")
    }
  }

  const openCreateDialog = () => {
    resetForm()
    setEditingNotification(null)
    setIsDialogOpen(true)
  }

  const openEditDialog = (notification: SystemNotification) => {
    setEditingNotification(notification)
    setFormData({
      title: migrateToI18n(notification.title),
      message: migrateToI18n(notification.message),
      type: notification.type,
      conditions: notification.conditions || {},
      isActive: notification.is_active
    })
    setIsDialogOpen(true)
  }

  const resetForm = () => {
    setFormData({
      title: {},
      message: {},
      type: "info",
      conditions: {},
      isActive: true
    })
  }

  const getTypeIcon = (type: string) => {
    switch (type) {
      case 'error': return <AlertTriangle className="w-4 h-4 text-red-500" />
      case 'warning': return <Bell className="w-4 h-4 text-yellow-500" />
      default: return <Info className="w-4 h-4 text-blue-500" />
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-lg font-semibold">系统通知管理</h3>
          <p className="text-sm text-gray-600">管理系统通知和公告</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={fetchNotifications}>
            <RefreshCw className="w-4 h-4 mr-2" />
            刷新
          </Button>
          <Button size="sm" onClick={openCreateDialog}>
            <Plus className="w-4 h-4 mr-2" />
            创建通知
          </Button>
        </div>
      </div>

      {loading ? (
        <div className="text-center py-8 text-gray-500">加载中...</div>
      ) : notifications.length === 0 ? (
        <Card><CardContent className="text-center py-8 text-gray-500">暂无通知</CardContent></Card>
      ) : (
        <div className="grid gap-4">
          {notifications.map((notification) => (
            <Card key={notification.id}>
              <CardContent className="p-4">
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-2">
                      {getTypeIcon(notification.type)}
                      <span className="font-semibold">{getLocalizedText(notification.title, 'zh-CN')}</span>
                      <Badge variant={notification.is_active ? "default" : "secondary"}>
                        {notification.is_active ? "激活" : "未激活"}
                      </Badge>
                      <Badge variant="outline">{notification.type}</Badge>
                    </div>
                    <p className="text-sm text-gray-600 mb-2">{getLocalizedText(notification.message, 'zh-CN')}</p>
                    <p className="text-xs text-gray-400">
                      创建于 {formatDbTimestamp(notification.created_at, "zh-CN")}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <Button size="sm" variant="outline" onClick={() => handleToggleStatus(notification.id)}>
                      <Power className="w-4 h-4" />
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => openEditDialog(notification)}>
                      <Edit2 className="w-4 h-4" />
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => handleDelete(notification.id)}>
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingNotification ? "编辑通知" : "创建通知"}</DialogTitle>
            <DialogDescription>配置系统通知及其展示条件</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <I18nInput
                label="标题"
                value={formData.title}
                onChange={(value) => setFormData({ ...formData, title: value })}
              />
            </div>
            <div className="space-y-2">
              <I18nInput
                label="消息内容"
                value={formData.message}
                onChange={(value) => setFormData({ ...formData, message: value })}
                multiline
                rows={3}
              />
            </div>
            <div className="space-y-2">
              <Label>类型</Label>
              <Select value={formData.type} onValueChange={(value: any) => setFormData({ ...formData, type: value })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="info">
                    <div className="flex items-center gap-2">
                      <Info className="w-4 h-4 text-blue-500" />
                      信息
                    </div>
                  </SelectItem>
                  <SelectItem value="warning">
                    <div className="flex items-center gap-2">
                      <Bell className="w-4 h-4 text-yellow-500" />
                      警告
                    </div>
                  </SelectItem>
                  <SelectItem value="error">
                    <div className="flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 text-red-500" />
                      错误
                    </div>
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* 使用新的可视化条件编辑器 */}
            <NotificationConditionsEditor
              value={formData.conditions}
              onChange={(conditions) => setFormData({ ...formData, conditions })}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsDialogOpen(false)}>取消</Button>
            <Button onClick={handleSave}>{editingNotification ? "更新" : "创建"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
