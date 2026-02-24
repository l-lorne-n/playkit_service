"use client"

import type React from "react"

import { useState } from "react"
import { Button } from "@playkit/ui/button"
import { Input } from "@playkit/ui/input"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@playkit/ui/dialog"
import { UserCheckIcon, Mail, Phone } from "lucide-react"
import { toast } from "sonner"
import { motion } from "framer-motion"

interface UserInfo {
  id: string
  email: string | null
  phoneNumber: string | null
  firstName: string | null
  lastName: string | null
  fullName: string
  imageUrl?: string
  role?: string
  createdAt?: number
  lastSignInAt?: number | null
  emailVerified?: boolean
}

interface UserSearchDialogProps {
  children: React.ReactNode
  onUserSelected: (user: UserInfo) => void
  title?: string
  description?: string
}

export function UserSearchDialog({
  children,
  onUserSelected,
  title = "搜索用户",
  description = "输入用户的邮箱地址或手机号来搜索用户",
}: UserSearchDialogProps) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState("")
  const [users, setUsers] = useState<UserInfo[]>([])
  const [searching, setSearching] = useState(false)
  const [selectedUser, setSelectedUser] = useState<UserInfo | null>(null)

  const handleSearch = async () => {
    if (!query.trim()) {
      setUsers([])
      return
    }

    if (query.trim().length < 2) {
      toast.error("输入太短", { description: "请输入至少2个字符进行搜索" })
      return
    }

    setSearching(true)
    try {
      const adminUrl = process.env.NEXT_PUBLIC_ADMIN_URL || 'https://admin.playkit.ai'
      const response = await fetch(`${adminUrl}/api/admin/users/search?query=${encodeURIComponent(query.trim())}&limit=20`)
      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.error || "用户搜索失败")
      }
      const data = await response.json()

      // 用户数据已经格式化好了，直接使用
      setUsers(data.users || [])
    } catch (error) {
      toast.error("搜索失败", { description: error instanceof Error ? error.message : "未知错误" })
      setUsers([])
    } finally {
      setSearching(false)
    }
  }

  // 实时搜索
  const handleQueryChange = (value: string) => {
    setQuery(value)
    setSelectedUser(null)
    
    // 防抖搜索
    const timeoutId = setTimeout(() => {
      handleSearch()
    }, 300)
    
    return () => clearTimeout(timeoutId)
  }

  const handleSelectUser = (user?: UserInfo) => {
    const userToSelect = user || selectedUser
    if (userToSelect) {
      onUserSelected(userToSelect)
      setOpen(false)
      // 重置状态
      setQuery("")
      setUsers([])
      setSelectedUser(null)
    }
  }

  const handleOpenChange = (newOpen: boolean) => {
    setOpen(newOpen)
    if (!newOpen) {
      // 关闭时重置状态
      setQuery("")
      setUsers([])
      setSelectedUser(null)
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent className="max-w-2xl max-h-[80vh]">
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          style={{ backdropFilter: 'blur(10px)' }}
        >
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>{description}</DialogDescription>
          </DialogHeader>
          
          <div className="space-y-4">
            {/* 搜索输入框 */}
            <div>
              <label className="text-sm font-medium">搜索用户</label>
              <div className="mt-1">
                <Input
                  value={query}
                  onChange={(e) => handleQueryChange(e.target.value)}
                  placeholder="输入姓名、邮箱、手机号或用户名进行搜索..."
                  className="w-full"
                />
              </div>
              {searching && (
                <p className="text-xs text-blue-600 mt-1">搜索中...</p>
              )}
            </div>

            {/* 用户列表 */}
            {users.length > 0 && (
              <div className="space-y-2 max-h-96 overflow-y-auto">
                <label className="text-sm font-medium">搜索结果 ({users.length})</label>
                <div className="space-y-2">
                  {users.map((user) => (
                    <div
                      key={user.id}
                      className={`p-3 border rounded-lg cursor-pointer transition-colors ${
                        selectedUser?.id === user.id
                          ? 'bg-blue-50 border-blue-300'
                          : 'hover:bg-gray-50 border-gray-200'
                      }`}
                      onClick={() => setSelectedUser(user)}
                      onDoubleClick={() => handleSelectUser(user)}
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex-1">
                          <div className="font-medium text-gray-900">
                            {user.fullName}
                          </div>
                          <div className="text-sm text-gray-500 space-y-1">
                            {user.email && (
                              <div className="flex items-center space-x-1">
                                <Mail className="h-3 w-3" />
                                <span>{user.email}</span>
                              </div>
                            )}
                            {user.phoneNumber && (
                              <div className="flex items-center space-x-1">
                                <Phone className="h-3 w-3" />
                                <span>{user.phoneNumber}</span>
                              </div>
                            )}
                            {user.role && user.role !== 'player' && (
                              <div className="text-xs">
                                角色: {user.role === 'developer' ? '开发者' :
                                      user.role === 'maintainer' ? '维护者' :
                                      user.role === 'administrator' ? '管理员' :
                                      user.role === 'super_admin' ? '超级管理员' :
                                      user.role === 'creator' ? '创建者' : user.role}
                              </div>
                            )}
                          </div>
                        </div>
                        <div className="text-xs text-gray-400 font-mono">
                          {user.id.slice(0, 8)}...
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* 选中用户确认 */}
            {selectedUser && (
              <div className="p-3 bg-green-50 border border-green-200 rounded-lg">
                <div className="flex items-center space-x-2 mb-2">
                  <UserCheckIcon className="h-4 w-4 text-green-600" />
                  <span className="font-medium text-green-800">已选择用户</span>
                </div>
                <div className="text-sm text-green-700">
                  <p><strong>姓名:</strong> {selectedUser.fullName}</p>
                  <p><strong>用户ID:</strong> {selectedUser.id}</p>
                </div>
              </div>
            )}

            {/* 无结果提示 */}
            {query.length >= 2 && !searching && users.length === 0 && (
              <div className="text-center py-8 text-gray-500">
                <p>未找到匹配的用户</p>
                <p className="text-sm mt-1">请尝试使用不同的关键词搜索</p>
              </div>
            )}
          </div>

          <div className="flex justify-end space-x-2 pt-4">
            <Button variant="outline" onClick={() => handleOpenChange(false)}>
              取消
            </Button>
            <Button onClick={() => handleSelectUser()} disabled={!selectedUser}>
              选择用户
            </Button>
          </div>
        </motion.div>
      </DialogContent>
    </Dialog>
  )
}
