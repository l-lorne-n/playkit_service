"use client"

import { useEffect, useState } from "react"
import { useSearchParams } from "next/navigation"
import { OAuthConsentForm } from "@/components/oauth/oauth-consent-form"
import { DeviceAuthConsentForm } from "@/components/oauth/device-auth-consent-form"
import { AuthScreen, AuthCard } from "@/components/auth/auth-card"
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
  requires_developer?: boolean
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
  const { t } = useTranslations()

  const isDeviceFlow = searchParams.get('flow') === 'device'
  const sessionId = searchParams.get('session_id')

  useEffect(() => {
    const fetchAuthData = async () => {
      try {
        if (isDeviceFlow && sessionId) {
          const response = await fetch(`/api/device-auth/session-info?session_id=${sessionId}`)
          const data = await response.json()
          if (response.status === 403 && data.requires_developer) {
            setPageData(data as PageData)
            return
          }
          if (!response.ok) throw new Error(data.error_description || 'Session not found')
          if (data.requires_login) {
            // Centralized login: hand off to the authenticator sign-in page with
            // the game branding context, then come back here for consent.
            const params = new URLSearchParams({
              redirect_url: window.location.pathname + window.location.search,
            })
            if (data.game?.id && data.game.id !== 'global') params.set('game_id', data.game.id)
            window.location.replace(`/sign-in?${params.toString()}`)
            return // keep the loading spinner while navigating
          }
          setPageData(data)
          return
        }
        // Fallback: if no flow specified, show error
        throw new Error('Invalid authorization request')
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
      <div className="flex min-h-screen items-center justify-center bg-gradient-to-b from-muted/40 to-background">
        <div className="text-center space-y-4">
          <Loader2 className="h-8 w-8 animate-spin mx-auto text-primary" />
          <p className="text-muted-foreground">{t('loading')}</p>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <AuthScreen>
        <AuthCard className="space-y-4 p-7 text-center sm:p-8">
          <div className="text-4xl">&#x26a0;&#xfe0f;</div>
          <h1 className="text-xl font-semibold tracking-tight">{t('auth_error_title')}</h1>
          <p className="text-sm text-muted-foreground">{error}</p>
        </AuthCard>
      </AuthScreen>
    )
  }

  if (pageData?.requires_developer) {
    return (
      <AuthScreen>
        <AuthCard className="space-y-6 p-7 text-center sm:p-8">
          <div className="text-5xl">&#x1f6ab;</div>
          <h1 className="text-xl font-semibold tracking-tight text-destructive">{t('403_config_error')}</h1>
          <div className="space-y-4 text-left">
            <p className="text-sm text-muted-foreground"><strong className="text-foreground">{t('403_not_developer')}</strong> {t('403_not_developer_desc')}</p>
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-300">
              <p className="font-medium">{t('403_if_developer')}</p>
              <p>{t('403_create_game_first')}</p>
              <p className="mt-2"><a href="https://playkit.ai/dashboard" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">{t('403_go_to_dashboard')}</a></p>
            </div>
          </div>
          <button onClick={() => window.close()} className="h-11 w-full rounded-lg bg-secondary text-sm font-medium text-secondary-foreground transition-colors hover:bg-secondary/80">{t('close_window')}</button>
        </AuthCard>
      </AuthScreen>
    )
  }

  // No data and no error: we are navigating to /sign-in — keep the spinner up.
  if (!pageData) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gradient-to-b from-muted/40 to-background">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    )
  }

  if (pageData.requires_consent) {
    if (isDeviceFlow && sessionId) {
      return (
        <AuthScreen>
          <DeviceAuthConsentForm game={pageData.game} sessionId={sessionId} scope={pageData.scope} isGlobalScope={pageData.is_global_scope} gamesCount={pageData.games_count} />
        </AuthScreen>
      )
    }
    // OAuthConsentForm renders its own full-screen split layout.
    return <OAuthConsentForm game={pageData.game} searchParams={searchParams} scope={pageData.scope} />

  }

  return null
}
