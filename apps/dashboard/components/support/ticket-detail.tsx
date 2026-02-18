"use client"

import { useState, useEffect, useRef } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@playkit/ui"
import { Button } from "@playkit/ui"
import { Badge } from "@playkit/ui"
import { Textarea } from "@playkit/ui"
import {
  ArrowLeft,
  MessageSquare,
  Clock,
  User,
  Send,
  AlertCircle,
  CheckCircle,
  XCircle,
  Tag,
  Calendar,
  Copy,
  RotateCcw
} from "lucide-react"
import { useUser, useAuth } from "@clerk/nextjs"
import { toast } from "sonner"
import { formatDistanceToNow } from "date-fns"
import { zhCN } from "date-fns/locale"
import Link from "next/link"
import { motion } from "framer-motion"
import { TicketWithDetails, TicketReply } from "@playkit/db"
import { formatDbDate } from "@/lib/date-utils"

interface TicketDetailProps {
  ticketId: string
}

const statusConfig = {
  open: { label: "待处理", color: "bg-blue-100 text-blue-800", icon: AlertCircle },
  pending: { label: "等待回复", color: "bg-yellow-100 text-yellow-800", icon: Clock },
  in_progress: { label: "处理中", color: "bg-orange-100 text-orange-800", icon: Clock },
  resolved: { label: "已解决", color: "bg-green-100 text-green-800", icon: CheckCircle },
  closed: { label: "已关闭", color: "bg-gray-100 text-gray-800", icon: CheckCircle },
  expired: { label: "已过期", color: "bg-red-100 text-red-800", icon: XCircle }
}

const priorityConfig = {
  low: { label: "低", color: "bg-gray-100 text-gray-800" },
  medium: { label: "中", color: "bg-blue-100 text-blue-800" },
  high: { label: "高", color: "bg-orange-100 text-orange-800" },
  urgent: { label: "紧急", color: "bg-red-100 text-red-800" }
}

export function TicketDetail({ ticketId }: TicketDetailProps) {
  const { user } = useUser()
  const { sessionClaims } = useAuth()
  const [ticket, setTicket] = useState<TicketWithDetails | null>(null)
  const [loading, setLoading] = useState(true)
  const [replyContent, setReplyContent] = useState("")
  const [submittingReply, setSubmittingReply] = useState(false)
  const [updatingStatus, setUpdatingStatus] = useState(false)
  const repliesEndRef = useRef<HTMLDivElement>(null)

  // 复制工单号
  const copyTicketNumber = () => {
    if (ticket?.ticket_number) {
      navigator.clipboard.writeText(ticket.ticket_number)
      toast.success("工单号已复制")
    }
  }

  // 滚动到最新回复
  const scrollToLatestReply = () => {
    repliesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }

  // 检查是否为管理员
  const userRole = (sessionClaims?.metadata as { role?: string })?.role
  const isAdmin = userRole && ['administrator', 'super_admin', 'creator'].includes(userRole)

  useEffect(() => {
    loadTicket()
  }, [ticketId])

  const loadTicket = async () => {
    setLoading(true)
    try {
      const response = await fetch(`/api/support/tickets/${ticketId}`)
      if (response.ok) {
        const data = await response.json()
        setTicket(data.ticket)
      } else {
        toast.error("获取工单详情失败")
      }
    } catch (error) {
      console.error("Failed to load ticket:", error)
      toast.error("获取工单详情失败")
    } finally {
      setLoading(false)
    }
  }

  const handleSubmitReply = async () => {
    if (!replyContent.trim() || !user) return

    setSubmittingReply(true)
    try {
      const response = await fetch(`/api/support/tickets/${ticketId}/replies`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          content: replyContent.trim()
        })
      })

      if (response.ok) {
        toast.success("回复提交成功")
        setReplyContent("")
        await loadTicket() // 重新加载工单详情
        // 延迟滚动，等待DOM更新
        setTimeout(scrollToLatestReply, 100)
      } else {
        const error = await response.json()
        toast.error(error.error || "提交回复失败")
      }
    } catch (error) {
      console.error("Failed to submit reply:", error)
      toast.error("提交回复失败")
    } finally {
      setSubmittingReply(false)
    }
  }

  const handleStatusChange = async (newStatus: string) => {
    if (!user) return

    setUpdatingStatus(true)
    try {
      const response = await fetch(`/api/support/tickets/${ticketId}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: newStatus
        })
      })

      if (response.ok) {
        toast.success("状态更新成功")
        loadTicket()
      } else {
        const error = await response.json()
        toast.error(error.error || "状态更新失败")
      }
    } catch (error) {
      console.error("Failed to update status:", error)
      toast.error("状态更新失败")
    } finally {
      setUpdatingStatus(false)
    }
  }

  if (loading) {
    return (
      <div className="container mx-auto px-4 py-8">
        <div className="flex justify-center py-16">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
        </div>
      </div>
    )
  }

  if (!ticket) {
    return (
      <div className="container mx-auto px-4 py-8">
        <Card>
          <CardContent className="py-16 text-center">
            <AlertCircle className="h-12 w-12 mx-auto text-gray-400 mb-4" />
            <h3 className="text-lg font-medium text-gray-900 mb-2">工单不存在</h3>
            <p className="text-gray-600 mb-6">请检查工单ID是否正确</p>
            <Button asChild>
              <Link href="/support">返回支持中心</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    )
  }

  const StatusIcon = statusConfig[ticket.status]?.icon || AlertCircle
  const statusStyle = statusConfig[ticket.status] || statusConfig.open
  const priorityStyle = priorityConfig[ticket.priority] || priorityConfig.medium
  const isSubmitter = user?.id === ticket.submitter_id
  const canReply = isSubmitter || isAdmin

  return (
    <div className="container mx-auto px-4 py-8 flex flex-col h-[calc(100vh-4rem)]">
      {/* 页面头部 - 返回按钮、工单号、状态、优先级 */}
      <div className="flex items-center justify-between mb-4 flex-shrink-0">
        <div className="flex items-center space-x-4">
          <Button variant="ghost" size="sm" asChild>
            <Link href="/support" className="flex items-center space-x-1">
              <ArrowLeft className="h-4 w-4" />
              <span>返回</span>
            </Link>
          </Button>
          <div className="flex items-center space-x-2">
            <Badge variant="outline" className="text-xs font-mono cursor-pointer hover:bg-gray-100" onClick={copyTicketNumber}>
              {ticket.ticket_number}
              <Copy className="h-3 w-3 ml-1" />
            </Badge>
            <Badge className={`text-xs ${statusStyle.color}`}>
              <StatusIcon className="h-3 w-3 mr-1" />
              {statusStyle.label}
            </Badge>
            <Badge variant="outline" className={`text-xs ${priorityStyle.color}`}>
              {priorityStyle.label}优先级
            </Badge>
          </div>
        </div>
      </div>

      {/* 标题行 */}
      <div className="mb-2 flex-shrink-0">
        <h1 className="text-2xl font-bold text-gray-900">{ticket.title}</h1>
        <p className="text-sm text-gray-500 mt-1">
          {ticket.category_name} · 提交于 {formatDistanceToNow(new Date(ticket.created_at), { addSuffix: true, locale: zhCN })}
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 flex-1 min-h-0">
        {/* 主内容 */}
        <div className="lg:col-span-2 flex flex-col min-h-0">
          {/* 工单描述 */}
          <Card className="flex-shrink-0 mb-4">
            <CardContent className="pt-4 space-y-4">
              <div className="bg-gray-50 rounded-lg p-4">
                <div className="whitespace-pre-wrap text-gray-900">
                  {ticket.description}
                </div>
              </div>

              {/* 标签 */}
              {ticket.tags && ticket.tags.length > 0 && (
                <div className="flex items-center space-x-2">
                  <Tag className="h-4 w-4 text-gray-400" />
                  <div className="flex flex-wrap gap-1">
                    {ticket.tags.map((tag) => (
                      <Badge key={tag} variant="secondary" className="text-xs">
                        {tag}
                      </Badge>
                    ))}
                  </div>
                </div>
              )}

              {/* 元信息 */}
              <div className="flex items-center gap-4 text-sm text-gray-600 pt-2 border-t">
                <div className="flex items-center space-x-1">
                  <User className="h-4 w-4" />
                  <span>{ticket.submitter_name || ticket.submitter_email}</span>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* 回复列表 - 可滚动区域 */}
          <Card className="flex-1 flex flex-col min-h-0">
            <CardHeader className="flex-shrink-0 pb-2">
              <CardTitle className="flex items-center space-x-2 text-base">
                <MessageSquare className="h-5 w-5" />
                <span>回复记录</span>
                <Badge variant="outline" className="text-xs">
                  {ticket.replies?.length || 0}
                </Badge>
              </CardTitle>
            </CardHeader>
            <CardContent className="flex-1 flex flex-col min-h-0 pt-0">
              {/* 回复列表滚动区域 */}
              <div className="flex-1 overflow-y-auto space-y-3 pr-2 min-h-0 max-h-[400px]">
                {ticket.replies && ticket.replies.length > 0 ? (
                  <>
                    {ticket.replies.map((reply, index) => {
                      // 系统消息样式
                      if (reply.author_role === 'system') {
                        return (
                          <motion.div
                            key={reply.id}
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            transition={{ duration: 0.2, delay: index * 0.05 }}
                            className="text-center py-2"
                          >
                            <span className="inline-block bg-gray-100 text-gray-600 text-xs px-3 py-1 rounded-full">
                              {reply.content} · {formatDistanceToNow(new Date(reply.created_at), { addSuffix: true, locale: zhCN })}
                            </span>
                          </motion.div>
                        )
                      }

                      // 管理员/负责人回复样式
                      const isMaintainer = reply.author_role === 'maintainer'

                      return (
                        <motion.div
                          key={reply.id}
                          initial={{ opacity: 0, y: 10 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ duration: 0.2, delay: index * 0.05 }}
                          className={`rounded-lg p-3 ${
                            isMaintainer
                              ? 'bg-blue-50 border-l-4 border-l-blue-500 border border-blue-100'
                              : 'bg-white border border-gray-200'
                          }`}
                        >
                          <div className="flex items-start justify-between mb-2">
                            <div className="flex items-center space-x-2">
                              <div className={`w-7 h-7 rounded-full flex items-center justify-center ${
                                isMaintainer ? 'bg-blue-500' : 'bg-gray-400'
                              }`}>
                                <span className="text-white text-xs font-medium">
                                  {reply.author_name?.charAt(0) || reply.author_email.charAt(0)}
                                </span>
                              </div>
                              <div>
                                <div className="font-medium text-sm flex items-center gap-1">
                                  {reply.author_name || reply.author_email}
                                  {isMaintainer && (
                                    <Badge variant="secondary" className="text-[10px] px-1 py-0 h-4">
                                      客服
                                    </Badge>
                                  )}
                                </div>
                              </div>
                            </div>
                            <div className="text-xs text-gray-500">
                              {formatDistanceToNow(new Date(reply.created_at), { addSuffix: true, locale: zhCN })}
                            </div>
                          </div>
                          <div className="whitespace-pre-wrap text-gray-900 text-sm pl-9">
                            {reply.content}
                          </div>
                        </motion.div>
                      )
                    })}
                    <div ref={repliesEndRef} />
                  </>
                ) : (
                  <div className="text-center py-8 text-gray-500">
                    <MessageSquare className="h-10 w-10 mx-auto mb-2 opacity-50" />
                    <p className="text-sm">暂无回复</p>
                  </div>
                )}
              </div>

              {/* 回复输入框 - sticky 底部 */}
              {canReply && (isAdmin || (ticket.status !== 'closed' && ticket.status !== 'expired')) && (
                <div className="flex-shrink-0 pt-3 mt-3 border-t bg-white">
                  <div className="flex gap-2">
                    <Textarea
                      placeholder="输入您的回复... (Ctrl+Enter 提交)"
                      value={replyContent}
                      onChange={(e) => setReplyContent(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && replyContent.trim() && !submittingReply) {
                          e.preventDefault()
                          handleSubmitReply()
                        }
                      }}
                      className="min-h-[60px] max-h-[120px] flex-1 resize-none"
                    />
                    <Button
                      onClick={handleSubmitReply}
                      disabled={!replyContent.trim() || submittingReply}
                      className="self-end"
                    >
                      <Send className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* 侧边栏 */}
        <div className="space-y-4 lg:sticky lg:top-4">
          {/* 操作按钮 */}
          {canReply && (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">操作</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {/* 用户操作：标记已解决 / 重新打开 */}
                {isSubmitter && (
                  <>
                    {ticket.status !== 'resolved' && ticket.status !== 'closed' ? (
                      <Button
                        variant="default"
                        className="w-full bg-green-600 hover:bg-green-700"
                        onClick={() => handleStatusChange('resolved')}
                        disabled={updatingStatus}
                      >
                        <CheckCircle className="h-4 w-4 mr-2" />
                        标记已解决
                      </Button>
                    ) : (
                      <Button
                        variant="outline"
                        className="w-full"
                        onClick={() => handleStatusChange('open')}
                        disabled={updatingStatus}
                      >
                        <RotateCcw className="h-4 w-4 mr-2" />
                        重新打开
                      </Button>
                    )}
                  </>
                )}

                {/* 管理员操作：关闭工单 / 重新打开 */}
                {isAdmin && !isSubmitter && (
                  <>
                    {ticket.status !== 'closed' ? (
                      <Button
                        variant="destructive"
                        className="w-full"
                        onClick={() => handleStatusChange('closed')}
                        disabled={updatingStatus}
                      >
                        <XCircle className="h-4 w-4 mr-2" />
                        关闭工单
                      </Button>
                    ) : (
                      <Button
                        variant="outline"
                        className="w-full"
                        onClick={() => handleStatusChange('open')}
                        disabled={updatingStatus}
                      >
                        <RotateCcw className="h-4 w-4 mr-2" />
                        重新打开
                      </Button>
                    )}
                  </>
                )}
              </CardContent>
            </Card>
          )}

          {/* 工单信息 - 简化版 */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">工单信息</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <div className="flex justify-between items-center">
                <span className="text-gray-500">分类</span>
                <span className="font-medium">{ticket.category_name}</span>
              </div>
              {ticket.assigned_to && (
                <div className="flex justify-between items-center">
                  <span className="text-gray-500">负责人</span>
                  <span className="font-medium">{ticket.assigned_to}</span>
                </div>
              )}
              <div className="flex justify-between items-center">
                <span className="text-gray-500">创建时间</span>
                <span>{formatDbDate(ticket.created_at, 'zh-CN')}</span>
              </div>
              {ticket.updated_at !== ticket.created_at && (
                <div className="flex justify-between items-center">
                  <span className="text-gray-500">更新时间</span>
                  <span>{formatDbDate(ticket.updated_at, 'zh-CN')}</span>
                </div>
              )}

              {/* 复制工单号按钮 */}
              <div className="pt-2 border-t mt-2">
                <Button
                  variant="ghost"
                  size="sm"
                  className="w-full text-gray-600 hover:text-gray-900"
                  onClick={copyTicketNumber}
                >
                  <Copy className="h-4 w-4 mr-2" />
                  复制工单号
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}