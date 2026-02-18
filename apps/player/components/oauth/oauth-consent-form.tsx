"use client"

import { useState } from "react"
import { useClerk, useUser } from "@clerk/nextjs"
import { Button } from "@playkit/ui"
import { CardAuth, CardContent, CardDescription, CardHeader, CardTitle } from "@playkit/ui"
import { Loader2, Shield, Gamepad2, Code2, LogOut } from "lucide-react"
import { ReadonlyURLSearchParams } from "next/navigation"
import Image from "next/image"
import { useTranslations } from "@/components/oauth/i18n"

interface GameInfo {
  id: string
  name: string
  icon: string | null
  description: string | null
}

interface OAuthConsentFormProps {
  game: GameInfo
  searchParams: ReadonlyURLSearchParams
  scope?: string
}

// Scope icon mapping
const SCOPE_ICONS: Record<string, typeof Gamepad2> = {
  'player:play': Gamepad2,
  'developer:full': Code2,
}

export function OAuthConsentForm({ game, searchParams, scope = 'player:play' }: OAuthConsentFormProps) {
  const { signOut } = useClerk()
  const { user } = useUser()
  const { t } = useTranslations()
  const [loading, setLoading] = useState(false)
  const [switchingAccount, setSwitchingAccount] = useState(false)
  const [error, setError] = useState("")

  const ScopeIcon = SCOPE_ICONS[scope] || SCOPE_ICONS['player:play']

  // Get scope info from i18n
  const getScopeInfo = () => {
    if (scope === 'developer:full') {
      return {
        title: t('scope_developer_full_title'),
        description: t('scope_developer_full_desc'),
      }
    }
    return {
      title: t('scope_player_play_title'),
      description: t('scope_player_play_desc'),
    }
  }
  const scopeInfo = getScopeInfo()

  const handleSwitchAccount = async () => {
    setSwitchingAccount(true)
    try {
      const currentUrl = window.location.href
      await signOut()
      // Manually redirect after sign out to ensure it works correctly
      window.location.href = currentUrl
    } catch (err) {
      console.error("Sign out error:", err)
      setSwitchingAccount(false)
    }
  }

  // Get user display name
  const userDisplayName = user?.primaryEmailAddress?.emailAddress
    || user?.primaryPhoneNumber?.phoneNumber
    || user?.firstName
    || user?.username
    || ''

  const handleApprove = async () => {
    setLoading(true)
    setError("")

    try {
      const response = await fetch("/api/oauth/consent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          game_id: searchParams.get("game_id"),
          redirect_uri: searchParams.get("redirect_uri"),
          state: searchParams.get("state"),
          code_challenge: searchParams.get("code_challenge"),
          approved: true,
          scope,
        }),
      })

      if (!response.ok) {
        const errorData = await response.json()
        throw new Error(errorData.error_description || "Authorization failed")
      }

      const data = await response.json()

      // Handle redirect (popup or redirect mode)
      if (window.opener) {
        // Popup mode: send message to opener window with code/error
        // Get target origin from URL params (passed by SDK)
        const urlParams = new URLSearchParams(window.location.search)
        const targetOrigin = urlParams.get('origin') || '*'

        console.log('[Consent] window.opener exists:', !!window.opener)
        console.log('[Consent] window.opener.closed:', window.opener?.closed)
        console.log('[Consent] targetOrigin from URL params:', targetOrigin)
        console.log('[Consent] data from API:', data)

        const messageData = {
          type: "external_auth_callback",
          ...data  // Contains either {code, state} or {redirect_uri}
        }

        console.log('[Consent] Message data:', messageData)

        window.opener.postMessage(
          messageData,
          targetOrigin
        )

        console.log('[Consent] postMessage called successfully')

        console.log('[Consent] Message sent, will close popup in 10000ms')
        // Delay closing to ensure message is sent
        setTimeout(() => {
          console.log('[Consent] Closing popup now')
          window.close()
        }, 10000)
      } else {
        // Redirect mode: navigate to redirect_uri
        if (data.redirect_uri) {
          window.location.href = data.redirect_uri
        }
      }
    } catch (err: any) {
      console.error("[OAuth Consent] Error:", err)
      setError(err.message || "Failed to authorize")
    } finally {
      setLoading(false)
    }
  }

  const handleDeny = async () => {
    setLoading(true)

    try {
      const response = await fetch("/api/oauth/consent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          game_id: searchParams.get("game_id"),
          redirect_uri: searchParams.get("redirect_uri"),
          state: searchParams.get("state"),
          code_challenge: searchParams.get("code_challenge"),
          approved: false,
          scope,
        }),
      })

      const data = await response.json()

      // Handle redirect
      if (window.opener) {
        // Popup mode: send error to opener window
        // Get target origin from URL params (passed by SDK)
        const urlParams = new URLSearchParams(window.location.search)
        const targetOrigin = urlParams.get('origin') || '*'

        console.log('[Consent] Sending deny postMessage to opener:', { targetOrigin, data })

        window.opener.postMessage(
          {
            type: "external_auth_callback",
            ...data  // Contains either {error, error_description, state} or {redirect_uri}
          },
          targetOrigin
        )

        console.log('[Consent] Deny message sent, will close popup in 10000ms')
        // Delay closing to ensure message is sent
        setTimeout(() => {
          console.log('[Consent] Closing popup now')
          window.close()
        }, 10000)
      } else {
        if (data.redirect_uri) {
          window.location.href = data.redirect_uri
        }
      }
    } catch (err: any) {
      console.error("[OAuth Consent] Deny error:", err)
    } finally {
      setLoading(false)
    }
  }

  return (
    <CardAuth>
      <CardHeader className="space-y-2 text-center">
        <div className="flex justify-center mb-4">
          {game.icon ? (
            <Image
              src={game.icon}
              alt={game.name}
              width={64}
              height={64}
              className="rounded-lg shadow-md"
            />
          ) : (
            <div className="w-16 h-16 bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center text-white text-2xl font-bold shadow-md">
              {game.name.charAt(0)}
            </div>
          )}
        </div>
        <CardTitle className="text-2xl font-bold">{t('consent_title')}</CardTitle>
        <CardDescription>
          {t('consent_about_to_play')}
          <span className="font-semibold text-foreground">{game.name}</span>
        </CardDescription>

        {/* Current user info with switch account option */}
        {userDisplayName && (
          <div className="flex items-center justify-center gap-2 pt-2 text-sm text-muted-foreground">
            <span className="truncate max-w-[200px]">{userDisplayName}</span>
            <span className="text-muted-foreground/50">·</span>
            <Button
              variant="link"
              size="sm"
              onClick={handleSwitchAccount}
              disabled={switchingAccount || loading}
              className="p-0 h-auto text-sm text-primary hover:text-primary/80 transition-colors duration-200"
            >
              {switchingAccount ? (
                <Loader2 className="h-3 w-3 animate-spin mr-1" />
              ) : (
                <LogOut className="h-3 w-3 mr-1" />
              )}
              {t('consent_switch_account')}
            </Button>
          </div>
        )}
      </CardHeader>

      <CardContent className="space-y-6">
        {/* Game description */}
        {game.description && (
          <div className="text-sm text-muted-foreground bg-fill-quaternary p-3">
            {game.description}
          </div>
        )}

        {/* Scope/Permissions - UI Enhanced */}
        <div className="space-y-3">
          <div className="flex items-center gap-2 text-sm font-medium">
            <Shield className="h-4 w-4 text-primary" />
            <span>{scopeInfo.title}</span>
          </div>

          <div className="text-sm bg-fill-tertiary p-4 space-y-2">
            <div className="flex items-start gap-2">
              <ScopeIcon className="h-4 w-4 mt-0.5 text-muted-foreground" />
              <p className="text-foreground">{scopeInfo.description}</p>
            </div>
          </div>
        </div>

        {/* Developer scope warning */}
        {scope === 'developer:full' && (
          <div className="text-sm text-amber-600 bg-amber-50 dark:bg-amber-950/50 p-3 border border-amber-200 dark:border-amber-800">
            {t('game_dev_warning')}
          </div>
        )}
        {/* Error message */}
        {error && (
          <div className="text-sm text-red-600 bg-red-50 dark:bg-red-950/50 p-3 border border-red-200 dark:border-red-800">
            {error}
          </div>
        )}

        {/* Action buttons - UI Enhanced */}
        <div className="space-y-2">
          <Button
            onClick={handleApprove}
            className="w-full transition-all duration-200 hover:shadow-md active:scale-[0.98]"
            size="lg"
            disabled={loading || switchingAccount}
          >
            {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {t('consent_allow')}
          </Button>

          <Button
            onClick={handleDeny}
            variant="outline"
            className="w-full transition-all duration-200 hover:bg-accent/50 active:scale-[0.98]"
            size="lg"
            disabled={loading || switchingAccount}
          >
            {t('consent_deny')}
          </Button>
        </div>
      </CardContent>
    </CardAuth>
  )
}
