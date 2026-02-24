"use client"

import { useState, useEffect } from "react"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@playkit/ui/alert-dialog"
import { Bell, Info, AlertTriangle, XCircle } from "lucide-react"
import { Badge } from "@playkit/ui/badge"
import { useLocale, useTranslations } from "next-intl"
import { getLocalizedText } from "@/lib/i18n-utils"

interface Notification {
  id: string
  title: string
  message: string
  type: 'info' | 'warning' | 'error'
}

interface GameNotificationsAlertProps {
  gameId: string | null
}

export function GameNotificationsAlert({ gameId }: GameNotificationsAlertProps) {
  const [notifications, setNotifications] = useState<Notification[]>([])
  const [loading, setLoading] = useState(false)
  const [open, setOpen] = useState(false)
  const locale = useLocale()
  const t = useTranslations("dashboard.notifications.gameAlert")

  useEffect(() => {
    if (!gameId) {
      setNotifications([])
      return
    }

    const fetchNotifications = async () => {
      setLoading(true)
      try {
        const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'https://api.playkit.ai'
        const response = await fetch(`${apiUrl}/api/health?gameId=${gameId}`)
        if (response.ok) {
          const data = await response.json()
          setNotifications(data.notifications || [])
        } else {
          console.error("[NOTIFICATIONS] Failed to fetch notifications:", response.status)
          setNotifications([])
        }
      } catch (error) {
        console.error("[NOTIFICATIONS] Error fetching notifications:", error)
        setNotifications([])
      } finally {
        setLoading(false)
      }
    }

    fetchNotifications()
  }, [gameId])

  if (loading || notifications.length === 0) {
    return null
  }

  const getNotificationIcon = (type: string) => {
    switch (type) {
      case 'error':
        return <XCircle className="size-4 text-red-600" />
      case 'warning':
        return <AlertTriangle className="size-4 text-orange-600" />
      case 'info':
      default:
        return <Info className="size-4 text-blue-600" />
    }
  }

  const getNotificationColor = (type: string) => {
    switch (type) {
      case 'error':
        return 'bg-red-50 border-red-200 text-red-800'
      case 'warning':
        return 'bg-orange-50 border-orange-200 text-orange-800'
      case 'info':
      default:
        return 'bg-blue-50 border-blue-200 text-blue-800'
    }
  }

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger asChild>
        <div className="flex items-center gap-2 px-3 py-2 text-xs rounded-md bg-gradient-to-r from-orange-500/10 to-red-500/10 border border-orange-500/20 hover:border-orange-500/40 transition-colors cursor-pointer backdrop-blur-md">
          <Bell className="size-4 text-orange-500 flex-shrink-0" />
          <div className="flex flex-col flex-1">
            <span className="font-medium text-foreground">{t("hasNotifications")}</span>
            <span className="text-muted-foreground">
              {t("count", { count: notifications.length })}
            </span>
          </div>
          <span className="text-xs text-orange-600 hover:text-orange-800 font-medium">
            {t("view")}
          </span>
        </div>
      </AlertDialogTrigger>
      <AlertDialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
        <AlertDialogHeader>
          <AlertDialogTitle className="flex items-center gap-2">
            <Bell className="size-5" />
            {t("systemNotifications")}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {t("description")}
          </AlertDialogDescription>
        </AlertDialogHeader>

        <div className="space-y-3 py-4">
          {notifications.map((notification) => (
            <div
              key={notification.id}
              className={`border rounded-lg p-4 ${getNotificationColor(notification.type)}`}
            >
              <div className="flex items-start gap-3">
                <div className="flex-shrink-0 mt-0.5">
                  {getNotificationIcon(notification.type)}
                </div>
                <div className="flex-1 space-y-1">
                  <div className="flex items-center gap-2">
                    <h4 className="font-semibold text-sm">{getLocalizedText(notification.title, locale)}</h4>
                    <Badge variant="outline" className="text-xs capitalize">
                      {notification.type === 'error' && t("error")}
                      {notification.type === 'warning' && t("warning")}
                      {notification.type === 'info' && t("info")}
                    </Badge>
                  </div>
                  <p className="text-sm whitespace-pre-wrap">{getLocalizedText(notification.message, locale)}</p>
                </div>
              </div>
            </div>
          ))}
        </div>

        <AlertDialogFooter>
          <AlertDialogAction>{t("dismiss")}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
