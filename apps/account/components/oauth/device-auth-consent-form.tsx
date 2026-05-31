"use client"

import { useState, useEffect, useCallback } from "react"
import { useClerk, useUser } from "@clerk/nextjs"
import { Button, Card, CardContent, CardDescription, CardHeader, CardTitle } from "@playkit/ui"
import { Loader2, Shield, CheckCircle2, Code2, Gamepad2, AlertTriangle, LogOut } from "lucide-react"
import Image from "next/image"
import { useTranslations } from "./i18n"

interface GameInfo {
  id: string
  name: string
  icon: string | null
  description: string | null
}

interface DeviceAuthConsentFormProps {
  game: GameInfo
  sessionId: string
  scope?: string
  isGlobalScope?: boolean
  gamesCount?: number
}

const SCOPE_ICONS: Record<string, typeof Gamepad2> = {
  'player:play': Gamepad2,
  'developer:full': Code2,
}

export function DeviceAuthConsentForm({ game, sessionId, scope = 'player:play', isGlobalScope = false, gamesCount }: DeviceAuthConsentFormProps) {
  const { signOut } = useClerk()
  const { user } = useUser()
  const [loading, setLoading] = useState(false)
  const [switchingAccount, setSwitchingAccount] = useState(false)
  const [error, setError] = useState("")
  const [success, setSuccess] = useState(false)
  const { t } = useTranslations()

  const userDisplayName = user?.primaryEmailAddress?.emailAddress
    || user?.primaryPhoneNumber?.phoneNumber
    || user?.firstName
    || user?.username
    || ''

  const handleSwitchAccount = async () => {
    setSwitchingAccount(true)
    try {
      await signOut({ redirectUrl: window.location.href })
    } catch (err) {
      console.error("Sign out error:", err)
      setSwitchingAccount(false)
    }
  }

  const ScopeIcon = SCOPE_ICONS[scope] || SCOPE_ICONS['player:play']
  const scopeTitle = scope === 'developer:full' ? t('scope_developer_full_title') : t('scope_player_play_title')
  const scopeDescription = scope === 'developer:full' ? t('scope_developer_full_desc') : t('scope_player_play_desc')

  const sendCancelRequest = useCallback(() => {
    const data = JSON.stringify({
      session_id: sessionId,
      approved: false,
      reason: "user_closed_page"
    })
    const blob = new Blob([data], { type: 'application/json' })
    navigator.sendBeacon("/api/internal/device-auth/consent", blob)
  }, [sessionId])

  useEffect(() => {
    if (success) return
    const handleBeforeUnload = () => {
      if (!success) sendCancelRequest()
    }
    window.addEventListener('beforeunload', handleBeforeUnload)
    return () => window.removeEventListener('beforeunload', handleBeforeUnload)
  }, [sessionId, success, sendCancelRequest])

  const handleApprove = async () => {
    setLoading(true)
    setError("")
    try {
      const response = await fetch("/api/internal/device-auth/consent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ session_id: sessionId, approved: true }),
      })
      if (!response.ok) {
        const errorData = await response.json()
        throw new Error(errorData.error_description || "Authorization failed")
      }
      setSuccess(true)
      window.close()
    } catch (err: any) {
      console.error("[DeviceAuth Consent] Error:", err)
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
        body: JSON.stringify({ session_id: sessionId, approved: false }),
      })
      window.close()
    } catch (err: any) {
      console.error("[DeviceAuth Consent] Deny error:", err)
      window.close()
    } finally {
      setLoading(false)
    }
  }

  if (success) {
    return (
      <Card className="w-full rounded-2xl border-border/60 shadow-sm">
        <CardHeader className="space-y-1 text-center">
          <div className="flex justify-center mb-4">
            <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center">
              <CheckCircle2 className="w-8 h-8 text-green-600" />
            </div>
          </div>
          <CardTitle className="text-2xl font-bold text-green-600">{t('consent_approved_title')}</CardTitle>
          <CardDescription>{t('consent_approved_desc')}</CardDescription>
        </CardHeader>
        <CardContent className="text-center">
          <p className="text-sm text-muted-foreground">{t('consent_approved_done')}</p>
        </CardContent>
      </Card>
    )
  }

  return (
    <Card className="w-full rounded-2xl border-border/60 shadow-sm">
      <CardHeader className="space-y-1 text-center">
        <div className="flex justify-center mb-4">
          {game.icon ? (
            <Image src={game.icon} alt={game.name} width={64} height={64} className="rounded-lg" />
          ) : (
            <div className="w-16 h-16 bg-gradient-to-br from-blue-500 to-purple-600 rounded-lg flex items-center justify-center text-white text-2xl font-bold">
              {game.name.charAt(0)}
            </div>
          )}
        </div>
        <CardTitle className="text-2xl font-bold">{t('consent_title')}</CardTitle>
        <CardDescription>
          <span className="font-semibold text-foreground">{game.name}</span>
          {' '}{t('consent_request_access')}
        </CardDescription>
        {userDisplayName && (
          <div className="flex items-center justify-center gap-2 pt-2 text-sm text-muted-foreground">
            <span className="truncate max-w-[200px]">{userDisplayName}</span>
            <span className="text-muted-foreground/50">&middot;</span>
            <Button variant="link" size="sm" onClick={handleSwitchAccount} disabled={switchingAccount || loading} className="p-0 h-auto text-sm text-primary hover:text-primary/80">
              {switchingAccount ? <Loader2 className="h-3 w-3 animate-spin mr-1" /> : <LogOut className="h-3 w-3 mr-1" />}
              {t('consent_switch_account')}
            </Button>
          </div>
        )}
      </CardHeader>
      <CardContent className="space-y-6">
        {game.description && (
          <div className="text-sm text-muted-foreground bg-muted p-3 rounded-md">{game.description}</div>
        )}
        <div className="space-y-3">
          <div className="flex items-center gap-2 text-sm font-medium">
            <Shield className="h-4 w-4 text-primary" />
            <span>{scopeTitle}</span>
          </div>
          <div className="text-sm bg-muted/50 p-4 rounded-md space-y-2">
            <div className="flex items-start gap-2">
              <ScopeIcon className="h-4 w-4 mt-0.5 text-muted-foreground" />
              <p className="text-foreground">{scopeDescription}</p>
            </div>
          </div>
        </div>
        {isGlobalScope && scope === 'developer:full' && (
          <div className="text-sm text-red-700 bg-red-50 p-4 rounded-md border-2 border-red-300 space-y-2">
            <div className="flex items-center gap-2 font-bold">
              <AlertTriangle className="h-5 w-5" />
              <span>{t('global_dev_warning_title')}</span>
            </div>
            <p><strong>{t('global_dev_warning_line1')}{gamesCount ? ` (${gamesCount})` : ''}.</strong></p>
            <p>{t('global_dev_warning_line2')}</p>
            <p className="text-red-800 font-medium">{t('global_dev_warning_line3')}</p>
          </div>
        )}
        {!isGlobalScope && scope === 'developer:full' && (
          <div className="text-sm text-amber-600 bg-amber-50 p-3 rounded-md border border-amber-200">
            {t('game_dev_warning')}
          </div>
        )}
        {error && (
          <div className="text-sm text-red-600 bg-red-50 p-3 rounded-md border border-red-200">{error}</div>
        )}
        <div className="space-y-2">
          <Button onClick={handleApprove} className="w-full" size="lg" disabled={loading || switchingAccount}>
            {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {t('consent_allow')}
          </Button>
          <Button onClick={handleDeny} variant="outline" className="w-full" size="lg" disabled={loading || switchingAccount}>
            {t('consent_deny')}
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}
