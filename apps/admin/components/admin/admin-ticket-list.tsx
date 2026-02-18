"use client"

import { useState } from "react"
import { Card, CardContent } from "@playkit/ui"
import { Button } from "@playkit/ui"
import { Badge } from "@playkit/ui"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@playkit/ui"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@playkit/ui"
import { 
  MoreHorizontal,
  Eye,
  MessageSquare,
  User,
  Calendar,
  Clock,
  CheckCircle,
  AlertTriangle,
  XCircle,
  Settings
} from "lucide-react"
import { motion } from "framer-motion"
import { formatDistanceToNow } from "date-fns"
import { zhCN } from "date-fns/locale"
import Link from "next/link"
import { TicketWithDetails } from "@playkit/db"
import { AssignTicketDialog } from "./assign-ticket-dialog"

interface AdminTicketListProps {
  tickets: TicketWithDetails[]
  searchTerm: string
  onAssign: (ticketId: string, assignedTo: string) => void
  onRefresh: () => void
}

const statusConfig = {
  open: { label: "待处理", color: "bg-blue-100 text-blue-800", icon: AlertTriangle },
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

export function AdminTicketList({ tickets, searchTerm, onAssign, onRefresh }: AdminTicketListProps) {
  const [assignDialogOpen, setAssignDialogOpen] = useState(false)
  const [selectedTicket, setSelectedTicket] = useState<TicketWithDetails | null>(null)

  const filteredTickets = tickets.filter(ticket => {
    const matchesSearch = ticket.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
                         ticket.description.toLowerCase().includes(searchTerm.toLowerCase()) ||
                         ticket.ticket_number.toLowerCase().includes(searchTerm.toLowerCase()) ||
                         ticket.submitter_email.toLowerCase().includes(searchTerm.toLowerCase())
    return matchesSearch
  })

  const handleAssignClick = (ticket: TicketWithDetails) => {
    setSelectedTicket(ticket)
    setAssignDialogOpen(true)
  }

  const handleStatusChange = async (ticketId: string, newStatus: string) => {
    try {
      const response = await fetch(`/api/admin/support/tickets/${ticketId}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: newStatus })
      })

      if (response.ok) {
        onRefresh()
      }
    } catch (error) {
      console.error("Failed to update status:", error)
    }
  }

  if (filteredTickets.length === 0) {
    return (
      <Card>
        <CardContent className="py-12 text-center">
          <MessageSquare className="h-12 w-12 mx-auto text-gray-400 mb-4" />
          <h3 className="text-lg font-medium text-gray-900 mb-2">暂无工单</h3>
          <p className="text-gray-600">
            {searchTerm ? "没有找到符合条件的工单" : "还没有用户提交工单"}
          </p>
        </CardContent>
      </Card>
    )
  }

  return (
    <>
      <div className="space-y-3">
        {filteredTickets.map((ticket, index) => {
          const StatusIcon = statusConfig[ticket.status]?.icon || AlertTriangle
          const statusStyle = statusConfig[ticket.status] || statusConfig.open
          const priorityStyle = priorityConfig[ticket.priority] || priorityConfig.medium
          
          return (
            <motion.div
              key={ticket.id}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2, delay: index * 0.05 }}
            >
              <Card className="hover:shadow-md transition-shadow duration-200">
                <CardContent className="py-4">
                  <div className="flex items-start justify-between">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center space-x-2 mb-2">
                        <h3 className="font-semibold text-gray-900 truncate">
                          {ticket.title}
                        </h3>
                        <Badge variant="outline" className="text-xs">
                          {ticket.ticket_number}
                        </Badge>
                      </div>
                      
                      <p className="text-sm text-gray-600 mb-3 line-clamp-2">
                        {ticket.description}
                      </p>
                      
                      <div className="flex flex-wrap items-center gap-2 mb-3">
                        <Badge className={`text-xs ${statusStyle.color}`}>
                          <StatusIcon className="h-3 w-3 mr-1" />
                          {statusStyle.label}
                        </Badge>
                        
                        <Badge variant="outline" className={`text-xs ${priorityStyle.color}`}>
                          {priorityStyle.label}优先级
                        </Badge>
                        
                        {ticket.category_name && (
                          <Badge variant="outline" className="text-xs">
                            {ticket.category_name}
                          </Badge>
                        )}

                        {ticket.assigned_to && (
                          <Badge variant="outline" className="text-xs bg-purple-50 text-purple-700">
                            <User className="h-3 w-3 mr-1" />
                            已指派
                          </Badge>
                        )}
                      </div>
                      
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs text-gray-500">
                        <div className="flex items-center">
                          <User className="h-3 w-3 mr-1" />
                          <span>提交者: {ticket.submitter_name || ticket.submitter_email}</span>
                        </div>
                        
                        <div className="flex items-center">
                          <Calendar className="h-3 w-3 mr-1" />
                          <span>
                            创建于 {formatDistanceToNow(new Date(ticket.created_at), { 
                              addSuffix: true, 
                              locale: zhCN 
                            })}
                          </span>
                        </div>
                        
                        {ticket.reply_count && (
                          <div className="flex items-center">
                            <MessageSquare className="h-3 w-3 mr-1" />
                            <span>{ticket.reply_count} 回复</span>
                          </div>
                        )}
                      </div>
                    </div>
                    
                    <div className="ml-4 flex items-center space-x-2">
                      {/* 快速状态更新 */}
                      <Select
                        value={ticket.status}
                        onValueChange={(value) => handleStatusChange(ticket.id, value)}
                      >
                        <SelectTrigger className="w-32 h-8 text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="open">待处理</SelectItem>
                          <SelectItem value="pending">等待回复</SelectItem>
                          <SelectItem value="in_progress">处理中</SelectItem>
                          <SelectItem value="resolved">已解决</SelectItem>
                          <SelectItem value="closed">已关闭</SelectItem>
                        </SelectContent>
                      </Select>

                      <Button variant="outline" size="sm" asChild>
                        <Link href={`/support/tickets/${ticket.id}`} target="_blank">
                          <Eye className="h-4 w-4 mr-1" />
                          查看
                        </Link>
                      </Button>
                      
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="sm">
                            <MoreHorizontal className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onClick={() => handleAssignClick(ticket)}>
                            <User className="h-4 w-4 mr-2" />
                            指派工单
                          </DropdownMenuItem>
                          <DropdownMenuItem asChild>
                            <Link href={`/support/tickets/${ticket.id}`} target="_blank">
                              <Eye className="h-4 w-4 mr-2" />
                              查看详情
                            </Link>
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </motion.div>
          )
        })}
      </div>

      {/* 指派工单对话框 */}
      {selectedTicket && (
        <AssignTicketDialog
          open={assignDialogOpen}
          onOpenChange={setAssignDialogOpen}
          ticket={selectedTicket}
          onAssign={(assignedTo) => {
            onAssign(selectedTicket.id, assignedTo)
            setAssignDialogOpen(false)
            setSelectedTicket(null)
          }}
        />
      )}
    </>
  )
}