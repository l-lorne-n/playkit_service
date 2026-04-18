"use client"

import { AlertTriangle, Chrome, Globe } from "lucide-react"
import { useTranslations } from "next-intl"

interface UnsupportedBrowserNoticeProps {
  browserName: string | null
}

export function UnsupportedBrowserNotice({ browserName }: UnsupportedBrowserNoticeProps) {
  const t = useTranslations("dashboard.unsupportedBrowser")

  return (
    <div className="min-h-screen bg-gradient-to-br from-amber-50 to-orange-100 dark:from-amber-950 dark:to-orange-950 flex items-center justify-center p-4">
      <div className="max-w-lg mx-auto bg-white dark:bg-gray-900 rounded-xl shadow-lg p-8 border border-amber-200 dark:border-amber-800">
        <div className="flex justify-center mb-6">
          <div className="bg-amber-100 p-4 rounded-full">
            <AlertTriangle className="h-12 w-12 text-amber-600" />
          </div>
        </div>

        <h1 className="text-2xl font-bold text-center text-gray-900 mb-4">
          {t("title")}
        </h1>

        {browserName && (
          <p className="text-center text-amber-700 bg-amber-50 py-2 px-4 rounded-lg mb-4 text-sm">
            {t.rich("detectedBrowser", {
              name: () => <span className="font-semibold">{browserName}</span>,
            })}
          </p>
        )}

        <p className="text-gray-600 text-center mb-6">
          {t("description")}
        </p>


        <div className="text-center">
          <p className="text-xs text-gray-500 mb-2">
            {t("wechatHint")}
          </p>
          <p className="text-xs text-gray-500 font-medium">
            {t("openInBrowser")}
          </p>
        </div>


      </div>
    </div>
  )
}
