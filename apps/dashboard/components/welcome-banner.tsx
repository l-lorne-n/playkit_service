'use client'

import { useState, useEffect } from 'react'
import { X, Sparkles, Rocket } from 'lucide-react'
import { Alert, AlertDescription } from "@playkit/ui/alert"
import { Button } from "@playkit/ui/button"
import { useTranslations } from "next-intl"

interface WelcomeBannerProps {
  onDismiss?: () => void
}

export function WelcomeBanner({ onDismiss }: WelcomeBannerProps) {
  const t = useTranslations("dashboard.welcome")
  const [isVisible, setIsVisible] = useState(true)

  useEffect(() => {
    // 自动隐藏横幅（可选）
    const timer = setTimeout(() => {
      if (onDismiss) {
        handleDismiss()
      }
    }, 10000) // 10秒后自动隐藏

    return () => clearTimeout(timer)
  }, [onDismiss])

  const handleDismiss = () => {
    setIsVisible(false)
    if (onDismiss) {
      onDismiss()
    }
  }

  if (!isVisible) return null

  return (
    <Alert className="border-green-200 bg-gradient-to-r from-green-50 to-blue-50 mb-6">
      <div className="flex items-start justify-between">
        <div className="flex items-start space-x-3">
          <div className="flex-shrink-0">
            <div className="w-8 h-8 bg-green-100 rounded-full flex items-center justify-center">
              <Sparkles className="w-4 h-4 text-green-600" />
            </div>
          </div>
          <div className="flex-1">
            <AlertDescription className="text-green-800">
              <div className="font-semibold mb-1">🎉 {t("title")}</div>
              <p className="text-sm mb-2">
                {t("subtitle")}
              </p>
              <ul className="text-sm space-y-1 list-disc list-inside ml-2">
                <li>{t("feature1")}</li>
                <li>{t("feature2")}</li>
                <li>{t("feature3")}</li>
                <li>{t("feature4")}</li>
              </ul>
            </AlertDescription>
          </div>
        </div>
        <Button
          variant="ghost"
          size="sm"
          onClick={handleDismiss}
          className="flex-shrink-0 text-green-600 hover:text-green-700 hover:bg-green-100"
        >
          <X className="w-4 h-4" />
        </Button>
      </div>
      <div className="mt-3 flex items-center space-x-2">
        <Button
          size="sm"
          className="bg-green-600 hover:bg-green-700 text-white"
          onClick={() => {
            // 这里可以跳转到文档或教程
            window.open('https://docs.developerworks.com/getting-started', '_blank')
          }}
        >
          <Rocket className="w-3 h-3 mr-1" />
          {t("viewAdvanced")}
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={handleDismiss}
        >
          {t("gotIt")}
        </Button>
      </div>
    </Alert>
  )
}