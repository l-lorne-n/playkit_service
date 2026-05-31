"use client"

import { useState } from "react"
import { useClerk, useUser } from "@clerk/nextjs"
import { Button, Card, CardContent, CardDescription, CardHeader, CardTitle } from "@playkit/ui"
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

  const getScopeInfo = () => {
    if (scope === 'developer:full') {
      return { title: t('scope_developer_full_title'), description: t('scope_developer_full_desc') }
    }
    return { title: t('scope_player_play_title'), description: t('scope_player_play_desc') }
  }
  const scopeInfo = getScopeInfo()

  const handleSwitchAccount = async () => {
    setSwitchingAccount(true)
    try {
      await signOut({ redirectUrl: window.location.href })
    } catch (err) {
      console.error("Sign out error:", err)
      setSwitchingAccount(false)
    }
  }

  const userDisplayName = user?.primaryEmailAddress?.emailAddress
    || user?.primaryPhoneNumber?.phoneNumber
    || user?.firstName
    || user?.username
    || ''

  const handleApprove = async () => {
    setLoading(true)
    setError("")
    try {
      const response = await fetch("/api/internal/device-auth/consent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          session_id: searchParams.get("session_id"),
          approved: true,
        }),
      })
      if (!response.ok) {
        const errorData = await response.json()
        throw new Error(errorData.error_description || "Authorization failed")
      }
      // Handle popup vs redirect
      if (window.opener) {
        const urlParams = new URLSearchParams(window.location.search)
        const targetOrigin = urlParams.get('origin') || '*'
        const data = await response.json()
        window.opener.postMessage({ type: "external_auth_callback", ...data }, targetOrigin)
        setTimeout(() => window.close(), 10000)
      } else {
        window.close()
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
      await fetch("/api/internal/device-auth/consent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          session_id: searchParams.get("session_id"),
          approved: false,
        }),
      })
      if (window.opener) {
        setTimeout(() => window.close(), 10000)
      } else {
        window.close()
      }
    } catch (err: any) {
      console.error("[OAuth Consent] Deny error:", err)
    } finally {
      setLoading(false)
    }
  }

  return (
    <Card className="w-full rounded-2xl border-border/60 shadow-sm">
      <CardHeader className="space-y-2 text-center">
        <div className="flex justify-center mb-4">
          {game.icon ? (
            <Image src={game.icon} alt={game.name} width={64} height={64} className="rounded-lg shadow-md" />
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
        {userDisplayName && (
          <div className="flex items-center justify-center gap-2 pt-2 text-sm text-muted-foreground">
            <span className="truncate max-w-[200px]">{userDisplayName}</span>
            <span className="text-muted-foreground/50">&middot;</span>
            <Button variant="link" size="sm" onClick={handleSwitchAccount} disabled={switchingAccount || loading} className="p-0 h-auto text-sm text-primary hover:text-primary/80 transition-colors duration-200">
              {switchingAccount ? <Loader2 className="h-3 w-3 animate-spin mr-1" /> : <LogOut className="h-3 w-3 mr-1" />}
              {t('consent_switch_account')}
            </Button>
          </div>
        )}
      </CardHeader>
      <CardContent className="space-y-6">
        {game.description && (
          <div className="text-sm text-muted-foreground rounded-lg bg-fill-quaternary p-3">{game.description}</div>
        )}
        <div className="space-y-3">
          <div className="flex items-center gap-2 text-sm font-medium">
            <Shield className="h-4 w-4 text-primary" />
            <span>{scopeInfo.title}</span>
          </div>
          <div className="text-sm rounded-lg bg-fill-tertiary p-4 space-y-2">
            <div className="flex items-start gap-2">
              <ScopeIcon className="h-4 w-4 mt-0.5 text-muted-foreground" />
              <p className="text-foreground">{scopeInfo.description}</p>
            </div>
          </div>
        </div>
        {scope === 'developer:full' && (
          <div className="text-sm text-amber-600 bg-amber-50 dark:bg-amber-950/50 rounded-lg p-3 border border-amber-200 dark:border-amber-800">
            {t('game_dev_warning')}
          </div>
        )}
        {error && (
          <div className="text-sm text-red-600 bg-red-50 dark:bg-red-950/50 rounded-lg p-3 border border-red-200 dark:border-red-800">{error}</div>
        )}
        <div className="space-y-2">
          <Button onClick={handleApprove} className="w-full transition-all duration-200 hover:shadow-md active:scale-[0.98]" size="lg" disabled={loading || switchingAccount}>
            {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {t('consent_allow')}
          </Button>
          <Button onClick={handleDeny} variant="outline" className="w-full transition-all duration-200 hover:bg-accent/50 active:scale-[0.98]" size="lg" disabled={loading || switchingAccount}>
            {t('consent_deny')}
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}
