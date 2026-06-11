"use client"

import { useState } from "react"
import { useClerk, useUser } from "@clerk/nextjs"
import { Button } from "@playkit/ui"
import { Loader2, Shield, Gamepad2, Code2, LogOut, User } from "lucide-react"
import { ReadonlyURLSearchParams } from "next/navigation"
import { useTranslations } from "@/components/oauth/i18n"
import { AuthShell } from "@/components/auth/auth-shell"
import { randomHeroArt } from "@/components/auth/hero-art"

interface GameInfo {
  id: string
  name: string
  icon: string | null
  description: string | null
  promo_image_url?: string | null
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
  // Key art for the left panel: the game's uploaded promo image, else a random
  // sample cover (stable for the life of this view).
  const [fallbackArt] = useState(randomHeroArt)
  const artSrc = game.promo_image_url || fallbackArt

  const ScopeIcon = SCOPE_ICONS[scope] || SCOPE_ICONS['player:play']
  const scopeInfo = scope === 'developer:full'
    ? { title: t('scope_developer_full_title'), description: t('scope_developer_full_desc') }
    : { title: t('scope_player_play_title'), description: t('scope_player_play_desc') }

  const userDisplayName = user?.primaryEmailAddress?.emailAddress
    || user?.primaryPhoneNumber?.phoneNumber
    || user?.firstName
    || user?.username
    || ''
  const initial = (userDisplayName.trim()[0] || 'U').toUpperCase()

  const handleSwitchAccount = async () => {
    setSwitchingAccount(true)
    try {
      await signOut({ redirectUrl: window.location.href })
    } catch (err) {
      console.error("Sign out error:", err)
      setSwitchingAccount(false)
    }
  }

  const handleApprove = async () => {
    setLoading(true)
    setError("")
    try {
      const response = await fetch("/api/internal/device-auth/consent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ session_id: searchParams.get("session_id"), approved: true }),
      })
      if (!response.ok) {
        const errorData = await response.json()
        throw new Error(errorData.error_description || "Authorization failed")
      }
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
        body: JSON.stringify({ session_id: searchParams.get("session_id"), approved: false }),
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
    <AuthShell
      artSrc={artSrc}
      heroTitle={game.name}
      heroDesc={game.description || t('login_uses_playkit')}
      title={t('consent_authorize_title')}
      subtitle={<><span className="font-semibold text-foreground">{game.name}</span> {t('consent_request_access')}</>}
    >
      <div className="space-y-5">
        {/* Account identity */}
        <div className="flex items-center gap-2.5 border border-border/60 bg-muted/40 px-3 py-2">
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-emerald-500 text-[11px] font-semibold text-white">{initial}</span>
          <span className="min-w-0 flex-1 truncate text-sm text-foreground">{userDisplayName}</span>
          <button type="button" onClick={handleSwitchAccount} disabled={switchingAccount || loading} className="flex items-center gap-1 text-xs font-medium text-primary transition-colors hover:text-primary/80 disabled:opacity-50">
            {switchingAccount ? <Loader2 className="h-3 w-3 animate-spin" /> : <LogOut className="h-3 w-3" />}
            {t('consent_switch_account')}
          </button>
        </div>

        {/* Scopes */}
        <div>
          <p className="mb-2 flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-muted-foreground">
            <Shield className="h-3.5 w-3.5 text-primary" />{t('consent_scopes_label')}
          </p>
          <div className="border border-border/60">
            <div className="flex gap-3 p-3.5">
              <span className="flex h-8 w-8 flex-none items-center justify-center bg-primary/10 text-primary"><ScopeIcon className="h-4 w-4" /></span>
              <div><p className="text-sm font-medium text-foreground">{scopeInfo.title}</p><p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{scopeInfo.description}</p></div>
            </div>
            <div className="flex gap-3 border-t border-border/60 p-3.5">
              <span className="flex h-8 w-8 flex-none items-center justify-center bg-primary/10 text-primary"><User className="h-4 w-4" /></span>
              <div><p className="text-sm font-medium text-foreground">{t('scope_basic_title')}</p><p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{t('scope_basic_desc')}</p></div>
            </div>
          </div>
        </div>

        {scope === 'developer:full' && (
          <div className="border border-amber-200 bg-amber-50 p-3 text-sm text-amber-700 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-300">{t('game_dev_warning')}</div>
        )}
        {error && (
          <div className="border border-red-200 bg-red-50 p-3 text-sm text-red-600 dark:border-red-900 dark:bg-red-950/40">{error}</div>
        )}

        <div className="flex gap-2.5">
          <Button variant="outline" onClick={handleDeny} disabled={loading || switchingAccount} className="h-11 flex-1">{t('consent_deny')}</Button>
          <Button onClick={handleApprove} disabled={loading || switchingAccount} className="h-11 flex-[1.6]">
            {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}{t('consent_allow')}
          </Button>
        </div>
      </div>
    </AuthShell>
  )
}
