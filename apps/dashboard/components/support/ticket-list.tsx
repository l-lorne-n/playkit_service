"use client"

import { useState, useEffect } from "react"
import { Card, CardContent } from "@playkit/ui/card"
import { Badge } from "@playkit/ui/badge"
import { Button } from "@playkit/ui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@playkit/ui/select"
import { Input } from "@playkit/ui/input"
import {
  Clock,
  MessageSquare,
  Search,
  AlertCircle,
  CheckCircle,
  XCircle,
  Eye
} from "lucide-react"
import { motion } from "framer-motion"
import { formatDistanceToNow } from "date-fns"
import { zhCN, enUS } from "date-fns/locale"
import Link from "next/link"
import { TicketWithDetails } from "@playkit/db/operations/support-system"
import { getCategoryFriendlyName } from "@/lib/category-utils"
import { useTranslations, useLocale } from "next-intl"

interface TicketListProps {
  submitterId?: string
  assignedTo?: string
  categoryId?: string
  showAllTickets?: boolean
  refreshKey?: number
}

export function TicketList({ submitterId, assignedTo, categoryId, showAllTickets, refreshKey }: TicketListProps) {
  const t = useTranslations("dashboard.support")
  const locale = useLocale()
  const [tickets, setTickets] = useState<TicketWithDetails[]>([])
  const [loading, setLoading] = useState(true)
  const [searchTerm, setSearchTerm] = useState("")
  const [statusFilter, setStatusFilter] = useState<string>("all")
  const [priorityFilter, setPriorityFilter] = useState<string>("all")

  const statusConfig = {
    open: { label: t("status.open"), color: "bg-blue-100 text-blue-800", icon: AlertCircle },
    pending: { label: t("status.pending"), color: "bg-yellow-100 text-yellow-800", icon: Clock },
    in_progress: { label: t("status.inProgress"), color: "bg-orange-100 text-orange-800", icon: Clock },
    resolved: { label: t("status.resolved"), color: "bg-green-100 text-green-800", icon: CheckCircle },
    closed: { label: t("status.closed"), color: "bg-gray-100 text-gray-800", icon: CheckCircle },
    expired: { label: t("status.expired"), color: "bg-red-100 text-red-800", icon: XCircle }
  }

  const priorityConfig = {
    low: { label: t("list.priorityLow"), color: "bg-gray-100 text-gray-800" },
    medium: { label: t("list.priorityMedium"), color: "bg-blue-100 text-blue-800" },
    high: { label: t("list.priorityHigh"), color: "bg-orange-100 text-orange-800" },
    urgent: { label: t("list.priorityUrgent"), color: "bg-red-100 text-red-800" }
  }

  useEffect(() => {
    loadTickets()
  }, [submitterId, assignedTo, categoryId, refreshKey])

  const loadTickets = async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams()
      if (submitterId) params.append('submitterId', submitterId)
      if (assignedTo) params.append('assignedTo', assignedTo)
      if (categoryId) params.append('categoryId', categoryId)

      const response = await fetch(`/api/support/tickets?${params.toString()}`)
      if (response.ok) {
        const data = await response.json()
        setTickets(data.tickets || [])
      }
    } catch (error) {
      console.error("Failed to load tickets:", error)
    } finally {
      setLoading(false)
    }
  }

  const filteredTickets = tickets.filter(ticket => {
    const matchesSearch = ticket.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
      ticket.description.toLowerCase().includes(searchTerm.toLowerCase()) ||
      ticket.ticket_number.toLowerCase().includes(searchTerm.toLowerCase())

    const matchesStatus = statusFilter === "all" || ticket.status === statusFilter
    const matchesPriority = priorityFilter === "all" || ticket.priority === priorityFilter

    return matchesSearch && matchesStatus && matchesPriority
  })

  const dateLocale = locale === 'zh-CN' ? zhCN : enUS

  if (loading) {
    return (
      <div className="py-8">
        <div className="flex justify-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {/* 筛选器 */}
      <div className="flex flex-col md:flex-row gap-4">
        <div className="flex-1 relative">
          <Search className="absolute left-3 top-3 h-4 w-4 text-gray-400" />
          <Input
            placeholder={t("list.searchPlaceholder")}
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-10"
          />
        </div>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-full md:w-40">
            <SelectValue placeholder={t("list.allStatus")} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t("list.allStatus")}</SelectItem>
            {Object.entries(statusConfig).map(([status, config]) => (
              <SelectItem key={status} value={status}>
                {config.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={priorityFilter} onValueChange={setPriorityFilter}>
          <SelectTrigger className="w-full md:w-40">
            <SelectValue placeholder={t("list.allPriority")} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t("list.allPriority")}</SelectItem>
            {Object.entries(priorityConfig).map(([priority, config]) => (
              <SelectItem key={priority} value={priority}>
                {config.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* 工单列表 */}
      {filteredTickets.length === 0 ? (
        <div className="py-12 text-center">
          <MessageSquare className="h-12 w-12 mx-auto text-gray-400 mb-4" />
          <h3 className="text-lg font-medium text-gray-900 mb-2">{t("list.noTickets")}</h3>
          <p className="text-gray-600">
            {searchTerm || statusFilter !== "all" || priorityFilter !== "all"
              ? t("list.noMatchingTickets")
              : t("list.noCreatedTickets")
            }
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredTickets.map((ticket, index) => {
            const StatusIcon = statusConfig[ticket.status]?.icon || AlertCircle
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
                            {priorityStyle.label}{t("list.prioritySuffix")}
                          </Badge>

                          {ticket.category_name && (
                            <Badge variant="outline" className="text-xs">
                              {getCategoryFriendlyName(ticket.category_name, ticket.category_description || undefined)}
                            </Badge>
                          )}
                        </div>

                        <div className="flex items-center justify-between text-xs text-gray-500">
                          <div className="flex items-center space-x-4">
                            <span>
                              {formatDistanceToNow(new Date(ticket.created_at), {
                                addSuffix: true,
                                locale: dateLocale
                              })}
                            </span>
                            {ticket.reply_count && (
                              <span className="flex items-center">
                                <MessageSquare className="h-3 w-3 mr-1" />
                                {t("list.replies", { count: ticket.reply_count })}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="ml-4 flex items-center space-x-2">
                        <Button
                          variant="outline"
                          size="sm"
                          asChild
                        >
                          <Link href={`/support/tickets/${ticket.id}`}>
                            <Eye className="h-4 w-4 mr-1" />
                            {t("list.view")}
                          </Link>
                        </Button>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </motion.div>
            )
          })}
        </div>
      )}
    </div>
  )
}
