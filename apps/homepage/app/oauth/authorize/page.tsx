"use client"

import { useEffect, useState } from "react"
import { useSearchParams } from "next/navigation"
import { OAuthConsentForm } from "@/components/oauth/oauth-consent-form"
import { OAuthLoginForm } from "@/components/oauth/oauth-login-form"
import { OAuthWelcome } from "@/components/oauth/oauth-welcome"
import { DeviceAuthConsentForm } from "@/components/oauth/device-auth-consent-form"
import { Loader2 } from "lucide-react"
import { useTranslations } from "@/components/oauth/i18n"

interface GameInfo {
  id: string
  name: string
  icon: string | null
  description: string | null
}

interface PageData {
  requires_login?: boolean
  requires_consent?: boolean
  requires_developer?: boolean  // 403 error for non-developers
  user?: { id: string }
  game: GameInfo
  scope?: string
  is_global_scope?: boolean
  games_count?: number
  error?: string
  error_description?: string
}

export default function OAuthAuthorizePage() {
  const searchParams = useSearchParams()
  const [pageData, setPageData] = useState<PageData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [showLoginForm, setShowLoginForm] = useState(false)
  const { t, locale } = useTranslations()

  // 判断是否为 Device Auth 流程
  const isDeviceFlow = searchParams.get('flow') === 'device'
  const sessionId = searchParams.get('session_id')

  useEffect(() => {
    const fetchAuthData = async () => {
      try {
        // Device Auth 流程：从 session 获取游戏信息
        if (isDeviceFlow && sessionId) {
          const response = await fetch(`/api/device-auth/session-info?session_id=${sessionId}`)
          const data = await response.json()

          // Handle 403 error for non-developers (show special UI instead of error)
          if (response.status === 403 && data.requires_developer) {
            setPageData(data as PageData)
            return
          }

          if (!response.ok) {
            throw new Error(data.error_description || 'Session not found')
          }

          setPageData(data)
          return
        }

        // OAuth 流程：调用 /api/oauth/authorize 获取页面状态
        const params = new URLSearchParams(searchParams.toString())
        const response = await fetch(`/api/oauth/authorize?${params}`)

        if (!response.ok) {
          const errorData = await response.json()
          throw new Error(errorData.error_description || 'Authorization failed')
        }

        // 检查是否是重定向响应（auto-approve 场景）
        if (response.redirected || response.type === 'opaqueredirect') {
          // 浏览器会自动处理重定向
          return
        }

        const data = await response.json()

        // 检查是否有 redirect_uri（consent approved）
        if (data.redirect_uri) {
          window.location.href = data.redirect_uri
          return
        }

        setPageData(data)
      } catch (err: any) {
        console.error('[OAuth Authorize] Error:', err)
        setError(err.message || 'Failed to load authorization page')
      } finally {
        setLoading(false)
      }
    }

    fetchAuthData()
  }, [searchParams])

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="text-center space-y-4">
          <Loader2 className="h-8 w-8 animate-spin mx-auto text-primary" />
          <p className="text-muted-foreground">{t('loading')}</p>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-4">
        <div className="max-w-md w-full text-center space-y-4">
          <div className="text-red-600 text-5xl">⚠️</div>
          <h1 className="text-2xl font-bold">{t('auth_error_title')}</h1>
          <p className="text-muted-foreground">{error}</p>
        </div>
      </div>
    )
  }

  // Handle 403 error for non-developers trying to use global developer scope
  if (pageData?.requires_developer) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-4">
        <div className="max-w-md w-full text-center space-y-6 p-8 bg-card rounded-lg border shadow-lg">
          <div className="text-red-600 text-6xl">🚫</div>
          <h1 className="text-2xl font-bold text-red-600">{t('403_config_error')}</h1>
          <div className="space-y-4 text-left">
            <p className="text-muted-foreground">
              <strong>{t('403_not_developer')}</strong> {t('403_not_developer_desc')}
            </p>
            <div className="bg-amber-50 border border-amber-200 rounded-md p-4 text-sm text-amber-800">
              <p className="font-medium">{t('403_if_developer')}</p>
              <p>{t('403_create_game_first')}</p>
              <p className="mt-2">
                <a
                  href="https://playkit.ai/dashboard"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-blue-600 hover:underline"
                >
                  {t('403_go_to_dashboard')}
                </a>
              </p>
            </div>
          </div>
          <button
            onClick={() => window.close()}
            className="w-full bg-gray-100 hover:bg-gray-200 text-gray-800 py-2 px-4 rounded-md transition-colors"
          >
            {t('close_window')}
          </button>
        </div>
      </div>
    )
  }

  if (!pageData) {
    return null
  }

  // 需要登录
  if (pageData.requires_login) {
    // 先显示欢迎页面，点击登录后才显示登录表单
    if (!showLoginForm) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-background p-4">
          <OAuthWelcome
            game={pageData.game}
            onLogin={() => setShowLoginForm(true)}
          />
        </div>
      )
    }

    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-4">
        <OAuthLoginForm
          game={pageData.game}
          searchParams={searchParams}
        />
      </div>
    )
  }

  // 需要同意授权
  if (pageData.requires_consent) {
    // Device Auth 流程使用专用的 consent form
    if (isDeviceFlow && sessionId) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-background p-4">
          <DeviceAuthConsentForm
            game={pageData.game}
            sessionId={sessionId}
            scope={pageData.scope}
            isGlobalScope={pageData.is_global_scope}
            gamesCount={pageData.games_count}
          />
        </div>
      )
    }

    // OAuth 流程使用原有的 consent form
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-4">
        <OAuthConsentForm
          game={pageData.game}
          searchParams={searchParams}
          scope={pageData.scope}
        />
      </div>
    )
  }

  return null
}
