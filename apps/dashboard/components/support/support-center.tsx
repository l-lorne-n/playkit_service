"use client"

import { useState, useEffect } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@playkit/ui/card"
import { Button } from "@playkit/ui/button"
import { Badge } from "@playkit/ui/badge"
import {
  HelpCircle,
  FileText,
  ExternalLink,
  Ticket,
  Plus,
  Clock,
  CheckCircle,
  AlertCircle,
  XCircle
} from "lucide-react"
import { useUser } from "@clerk/nextjs"
import Link from "next/link"
import { TicketList } from "./ticket-list"
import { CreateTicketDialog } from "./create-ticket-dialog"
import { useTranslations } from "next-intl"

interface TicketStats {
  total: number
  byStatus: Record<string, number>
}

export function SupportCenter() {
  const t = useTranslations("dashboard.support")
  const { user } = useUser()
  const [ticketStats, setTicketStats] = useState<TicketStats>({ total: 0, byStatus: {} })
  const [createTicketOpen, setCreateTicketOpen] = useState(false)
  const [loading, setLoading] = useState(true)
  const [refreshKey, setRefreshKey] = useState(0)

  useEffect(() => {
    if (user) {
      loadTicketStats()
    }
  }, [user])

  const loadTicketStats = async () => {
    try {
      const response = await fetch(`/api/support/tickets/stats?submitterId=${user?.id}`)
      if (response.ok) {
        const stats = await response.json()
        setTicketStats(stats)
      }
    } catch (error) {
      console.error("Failed to load ticket stats:", error)
    } finally {
      setLoading(false)
    }
  }

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'open':
        return <AlertCircle className="h-4 w-4 text-blue-500" />
      case 'pending':
        return <Clock className="h-4 w-4 text-yellow-500" />
      case 'in_progress':
        return <Clock className="h-4 w-4 text-orange-500" />
      case 'resolved':
        return <CheckCircle className="h-4 w-4 text-green-500" />
      case 'closed':
        return <CheckCircle className="h-4 w-4 text-gray-500" />
      case 'expired':
        return <XCircle className="h-4 w-4 text-red-500" />
      default:
        return <HelpCircle className="h-4 w-4 text-gray-500" />
    }
  }

  const getStatusLabel = (status: string) => {
    const labels: Record<string, string> = {
      'open': t("status.open"),
      'pending': t("status.pending"),
      'in_progress': t("status.inProgress"),
      'resolved': t("status.resolved"),
      'closed': t("status.closed"),
      'expired': t("status.expired")
    }
    return labels[status] || status
  }

  return (
    <div className="space-y-6">
      {/* 快速操作卡片 */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card
          className="cursor-pointer hover:shadow-md transition-shadow duration-200"
          onClick={() => setCreateTicketOpen(true)}
        >
          <CardHeader className="pb-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-blue-100 rounded-lg flex items-center justify-center">
                <Plus className="h-5 w-5 text-blue-600" />
              </div>
              <div>
                <CardTitle className="text-lg">{t("actions.createTicket")}</CardTitle>
                <CardDescription>{t("actions.createTicketDesc")}</CardDescription>
              </div>
            </div>
          </CardHeader>
        </Card>

        <Link href="https://docs.playkit.ai/" target="_blank">
          <Card className="cursor-pointer hover:shadow-md transition-shadow duration-200 h-full">
            <CardHeader className="pb-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-green-100 rounded-lg flex items-center justify-center">
                  <FileText className="h-5 w-5 text-green-600" />
                </div>
                <div>
                  <CardTitle className="text-lg flex items-center gap-2">
                    {t("actions.viewDocs")}
                    <ExternalLink className="h-4 w-4" />
                  </CardTitle>
                  <CardDescription>{t("actions.viewDocsDesc")}</CardDescription>
                </div>
              </div>
            </CardHeader>
          </Card>
        </Link>
      </div>

      {/* 工单统计 */}
      {user && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-lg">{t("stats.title")}</CardTitle>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="flex justify-center py-4">
                <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-blue-600"></div>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-4">
                <div className="text-lg font-semibold text-gray-900">
                  {t("stats.total", { count: ticketStats.total })}
                </div>
                {Object.keys(ticketStats.byStatus).length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {Object.entries(ticketStats.byStatus).map(([status, count]) => (
                      <Badge key={status} variant="outline" className="flex items-center gap-1">
                        {getStatusIcon(status)}
                        <span>{getStatusLabel(status)}: {count}</span>
                      </Badge>
                    ))}
                  </div>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* 我的工单列表 */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between pb-3">
          <div>
            <CardTitle className="text-lg">{t("tickets.title")}</CardTitle>
            <CardDescription>{t("tickets.description")}</CardDescription>
          </div>
          <Button onClick={() => setCreateTicketOpen(true)} size="sm">
            <Plus className="h-4 w-4 mr-2" />
            {t("tickets.create")}
          </Button>
        </CardHeader>
        <CardContent>
          {user ? (
            <TicketList submitterId={user.id} refreshKey={refreshKey} />
          ) : (
            <div className="text-center py-8 text-gray-500">
              <Ticket className="h-12 w-12 mx-auto mb-2 opacity-50" />
              <p>{t("tickets.loginRequired")}</p>
            </div>
          )}
        </CardContent>
      </Card>

      {/* 常见问题 */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-lg">{t("faq.title")}</CardTitle>
          <CardDescription>{t("faq.description")}</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 border border-gray-200 rounded-lg hover:bg-gray-50 transition-colors">
              <h4 className="font-medium text-gray-900 mb-2">{t("faq.items.createGame.title")}</h4>
              <p className="text-sm text-gray-600">{t("faq.items.createGame.description")}</p>
            </div>
            <div className="p-4 border border-gray-200 rounded-lg hover:bg-gray-50 transition-colors">
              <h4 className="font-medium text-gray-900 mb-2">{t("faq.items.aiConfig.title")}</h4>
              <p className="text-sm text-gray-600">{t("faq.items.aiConfig.description")}</p>
            </div>
            <div className="p-4 border border-gray-200 rounded-lg hover:bg-gray-50 transition-colors">
              <h4 className="font-medium text-gray-900 mb-2">{t("faq.items.billing.title")}</h4>
              <p className="text-sm text-gray-600">{t("faq.items.billing.description")}</p>
            </div>
            <div className="p-4 border border-gray-200 rounded-lg hover:bg-gray-50 transition-colors">
              <h4 className="font-medium text-gray-900 mb-2">{t("faq.items.api.title")}</h4>
              <p className="text-sm text-gray-600">{t("faq.items.api.description")}</p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* 创建工单对话框 */}
      <CreateTicketDialog
        open={createTicketOpen}
        onOpenChange={setCreateTicketOpen}
        onSuccess={() => {
          loadTicketStats()
          setRefreshKey(prev => prev + 1)
        }}
      />
    </div>
  )
}
