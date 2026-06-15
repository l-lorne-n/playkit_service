"use client"

import { useState, useEffect, useCallback, useMemo } from "react"
import { useClerk, useUser } from "@clerk/nextjs"
import { Button, Input, Label, Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@playkit/ui"
import {
  Loader2, Shield, CheckCircle2, LogOut, User,
  Eye, Pencil, Trash2, Users, UserCog, KeyRound, KeySquare, ShieldOff,
  ScrollText, DollarSign, Activity, Sparkles, BarChart3, ShoppingBag, Server,
} from "lucide-react"
import { expandBundle, scopesAreClientDistributable } from "@playkit/auth/scopes"
import { useTranslations } from "./i18n"
import { AuthShell } from "@/components/auth/auth-shell"
import { randomHeroArt } from "@/components/auth/hero-art"

interface GameInfo {
  id: string
  name: string
  icon: string | null
  description: string | null
  promo_image_url?: string | null
}

export interface ConsentWorkspace {
  id: string
  kind: 'personal' | 'org' | 'shared'
  name: string | null
  games: Array<{ id: string; name: string; icon: string | null; role: string }>
}

export interface SpendPolicy {
  default_usd: number
  min_usd: number
  max_usd: number
}

interface DeviceAuthConsentFormProps {
  game: GameInfo
  sessionId: string
  scope?: string
  /**
   * The requested grant as a per-entry list (bundle aliases and/or atoms) from
   * session-info. The consent page expands these to per-capability rows. Falls
   * back to parsing the single `scope` string when absent (older payloads).
   */
  scopes?: string[]
  isGlobalScope?: boolean
  workspaces?: ConsentWorkspace[]
  spend?: SpendPolicy
  /** SDK that initiated the session (recorded server-side at initiate). */
  sdkType?: string | null
}

// One icon + i18n label key per canonical scope atom. The consent page renders
// one row per atom the requested grant expands to, so the user sees exactly the
// capabilities they're authorizing instead of a coarse bundle name.
const SCOPE_ATOM_ICONS: Record<string, typeof Shield> = {
  'game:read': Eye,
  'game:edit': Pencil,
  'game:delete': Trash2,
  'members:read': Users,
  'members:manage': UserCog,
  'token:read': KeyRound,
  'token:create': KeySquare,
  'token:revoke': ShieldOff,
  'logs:read': ScrollText,
  'spend:read': DollarSign,
  'activity:read': Activity,
  'ai:call': Sparkles,
  'player:profile_read': User,
  'usage:read': BarChart3,
  'iap:read': ShoppingBag,
  'microbackend:invoke': Server,
}

// Stable display order for capability rows (broad/runtime first, write/admin
// last) so the list reads consistently regardless of bundle expansion order.
const SCOPE_ATOM_ORDER = [
  'ai:call',
  'microbackend:invoke',
  'player:profile_read',
  'game:read',
  'usage:read',
  'iap:read',
  'spend:read',
  'logs:read',
  'activity:read',
  'members:read',
  'token:read',
  'game:edit',
  'members:manage',
  'token:create',
  'token:revoke',
  'game:delete',
]

// Atoms that consume the wallet — surfaced with a "may incur charges" marker.
const BILLABLE_ATOMS: ReadonlySet<string> = new Set(['ai:call', 'microbackend:invoke'])

/**
 * Device-auth consent in the same split layout as sign-in: the game's key art
 * (uploaded promo image, else a sample cover) with the game name on the left,
 * the consent flow in the form column on the right.
 */
export function DeviceAuthConsentForm({ game, sessionId, scope = 'player:play', scopes, isGlobalScope = false, workspaces = [], spend, sdkType }: DeviceAuthConsentFormProps) {
  const { signOut } = useClerk()
  const { user } = useUser()
  const [loading, setLoading] = useState(false)
  const [switchingAccount, setSwitchingAccount] = useState(false)
  const [error, setError] = useState("")
  const [success, setSuccess] = useState(false)
  const [switchHelpOpen, setSwitchHelpOpen] = useState(false)
  const { t } = useTranslations()
  // SDK-specific guidance for "I need a different game" — keyed off the
  // sdk_type the server recorded at initiate time (not client-supplied).
  const sdkKey = (sdkType || '').toLowerCase()
  const switchHelpBody = sdkKey === 'unity' ? t('switch_game_unity')
    : sdkKey === 'godot' ? t('switch_game_godot')
    : sdkKey === 'javascript' ? t('switch_game_js')
    : t('switch_game_generic')
  // Stable for the life of this view; the uploaded promo art wins.
  const [fallbackArt] = useState(randomHeroArt)
  const artSrc = game.promo_image_url || fallbackArt

  // Per-capability rows: expand the requested grant (bundle aliases and/or
  // atoms) to a de-duped, ordered list of canonical atoms. Prefer the explicit
  // `scopes` list; fall back to parsing the single `scope` string.
  const scopeAtoms = useMemo(() => {
    const source = scopes && scopes.length > 0 ? scopes : [scope]
    const atoms = new Set<string>()
    for (const s of source) {
      for (const atom of expandBundle(s)) atoms.add(atom)
    }
    const ordered = SCOPE_ATOM_ORDER.filter((a) => atoms.has(a))
    // Append any atom not in the known order (forward-compat with new scopes).
    for (const a of atoms) if (!ordered.includes(a)) ordered.push(a)
    return ordered
  }, [scopes, scope])

  // An ownership-class grant (anything not fully client-distributable, e.g.
  // developer:full) gets the "confirm you own this game" warning on the
  // game-bound path. Derived from the atoms so it tracks any privileged scope.
  const requiresOwnership = useMemo(
    () => scopeAtoms.length > 0 && !scopesAreClientDistributable(scopeAtoms),
    [scopeAtoms],
  )

  // Game picker (global developer scope): the token binds to exactly one game.
  const [workspaceId, setWorkspaceId] = useState<string>(workspaces[0]?.id ?? "")
  const activeWorkspace = useMemo(
    () => workspaces.find((w) => w.id === workspaceId) ?? workspaces[0],
    [workspaces, workspaceId],
  )
  const [selectedGameId, setSelectedGameId] = useState<string>(
    () => (workspaces.length === 1 && workspaces[0].games.length === 1 ? workspaces[0].games[0].id : ""),
  )

  // Required max-spend amount; prefilled with the per-token-type default.
  const [spendValue, setSpendValue] = useState<string>(spend ? String(spend.default_usd) : "")
  const spendNumber = Number(spendValue)
  const spendValid = !spend || (
    spendValue.trim() !== "" && Number.isFinite(spendNumber)
    && spendNumber >= spend.min_usd && spendNumber <= spend.max_usd
  )

  const switchWorkspace = (id: string) => {
    setWorkspaceId(id)
    const ws = workspaces.find((w) => w.id === id)
    setSelectedGameId(ws && ws.games.length === 1 ? ws.games[0].id : "")
  }

  const workspaceLabel = (ws: ConsentWorkspace) =>
    ws.kind === 'personal' ? t('consent_workspace_personal')
    : ws.kind === 'shared' ? t('consent_workspace_shared')
    : ws.name || ws.id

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
        body: JSON.stringify({
          session_id: sessionId,
          approved: true,
          ...(spend ? { initial_balance_usd: spendNumber } : {}),
          ...(isGlobalScope && selectedGameId ? { game_id: selectedGameId } : {}),
        }),
      })
      if (!response.ok) {
        const errorData = await response.json()
        throw new Error(errorData.error_description || "Authorization failed")
      }
      // Stay on the success screen — the polling client picks the token up on
      // its own, and auto-closing surprises users (some browsers block it too).
      setSuccess(true)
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

  const heroTitle = game.name
  const heroDesc = game.description || t('login_uses_playkit')

  if (success) {
    return (
      <AuthShell
        artSrc={artSrc}
        heroTitle={heroTitle}
        heroDesc={heroDesc}
        title={t('consent_approved_title')}
        subtitle={t('consent_approved_desc')}
      >
        <div className="space-y-4">
          <div className="flex items-center gap-3 border border-border/60 bg-muted/40 p-3.5">
            <CheckCircle2 className="h-5 w-5 flex-none text-emerald-500" />
            <p className="text-sm text-foreground">{t('consent_approved_done')}</p>
          </div>
          <Button variant="outline" onClick={() => window.close()} className="h-11 w-full">
            {t('close_window')}
          </Button>
        </div>
      </AuthShell>
    )
  }

  return (
    <AuthShell
      artSrc={artSrc}
      heroTitle={heroTitle}
      heroDesc={heroDesc}
      title={t('consent_title')}
      subtitle={<><span className="font-semibold text-foreground">{game.name}</span> {t('consent_request_access')}</>}
    >
      <div className="space-y-5">
        {/* Account identity */}
        {userDisplayName && (
          <div className="flex items-center gap-2.5 border border-border/60 bg-muted/40 px-3 py-2">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-emerald-500 text-[11px] font-semibold text-white">{initial}</span>
            <span className="min-w-0 flex-1 truncate text-sm text-foreground">{userDisplayName}</span>
            <button type="button" onClick={handleSwitchAccount} disabled={switchingAccount || loading} className="flex items-center gap-1 text-xs font-medium text-primary transition-colors hover:text-primary/80 disabled:opacity-50">
              {switchingAccount ? <Loader2 className="h-3 w-3 animate-spin" /> : <LogOut className="h-3 w-3" />}
              {t('consent_switch_account')}
            </button>
          </div>
        )}

        {/* Scopes */}
        <div>
          <p className="mb-2 flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-muted-foreground">
            <Shield className="h-3.5 w-3.5 text-primary" />{t('consent_scopes_label')}
          </p>
          <div className="max-h-72 overflow-y-auto border border-border/60">
            {/* Basic identity read is implied by every grant. */}
            <div className="flex gap-3 p-3.5">
              <span className="flex h-8 w-8 flex-none items-center justify-center bg-primary/10 text-primary"><User className="h-4 w-4" /></span>
              <div><p className="text-sm font-medium text-foreground">{t('scope_basic_title')}</p><p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{t('scope_basic_desc')}</p></div>
            </div>
            {scopeAtoms.map((atom) => {
              const AtomIcon = SCOPE_ATOM_ICONS[atom] || Shield
              const billable = BILLABLE_ATOMS.has(atom)
              return (
                <div key={atom} className="flex gap-3 border-t border-border/60 p-3.5">
                  <span className="flex h-8 w-8 flex-none items-center justify-center bg-primary/10 text-primary"><AtomIcon className="h-4 w-4" /></span>
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-foreground">
                      {t(`scope_atom_${atom}`)}
                      {billable && (
                        <span className="ml-1.5 inline-flex items-center border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-amber-700 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-300">{t('scope_billable_marker')}</span>
                      )}
                    </p>
                  </div>
                </div>
              )
            })}
          </div>
        </div>

        {/* Game picker — the issued token binds to exactly one selected game. */}
        {isGlobalScope && (
          <div className="space-y-3">
            {workspaces.length > 1 && (
              <div>
                <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">{t('consent_select_workspace')}</p>
                <div className="flex flex-wrap gap-1.5">
                  {workspaces.map((ws) => (
                    <button
                      key={ws.id}
                      type="button"
                      onClick={() => switchWorkspace(ws.id)}
                      className={`border px-3 py-1.5 text-xs font-medium transition-colors ${
                        activeWorkspace?.id === ws.id
                          ? 'border-primary bg-primary/10 text-primary'
                          : 'border-border/60 text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      {workspaceLabel(ws)}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <div>
              <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">{t('consent_select_game_label')}</p>
              <div className="max-h-56 overflow-y-auto border border-border/60">
                {(activeWorkspace?.games ?? []).map((g, i) => (
                  <label
                    key={g.id}
                    className={`flex cursor-pointer items-center gap-3 p-3 transition-colors ${i > 0 ? 'border-t border-border/60' : ''} ${
                      selectedGameId === g.id ? 'bg-primary/5' : 'hover:bg-muted/40'
                    }`}
                  >
                    <input
                      type="radio"
                      name="consent-game"
                      value={g.id}
                      checked={selectedGameId === g.id}
                      onChange={() => setSelectedGameId(g.id)}
                      className="h-4 w-4 accent-primary"
                    />
                    {g.icon ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={g.icon} alt="" className="h-8 w-8 rounded object-cover" />
                    ) : (
                      <span className="flex h-8 w-8 items-center justify-center bg-gradient-to-br from-blue-500 to-purple-600 text-sm font-bold text-white">{g.name.charAt(0)}</span>
                    )}
                    <span className="min-w-0 flex-1 truncate text-sm font-medium text-foreground">{g.name}</span>
                    {g.role === 'editor' && (
                      <span className="border border-border/60 px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-muted-foreground">{t('consent_game_role_editor')}</span>
                    )}
                  </label>
                ))}
              </div>
            </div>
            <div className="border border-amber-200 bg-amber-50 p-3 text-sm text-amber-700 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-300">
              <span className="font-medium">{t('dev_pick_warning_title')}</span> — {t('dev_pick_warning_body')}
            </div>
          </div>
        )}
        {!isGlobalScope && requiresOwnership && (
          <div className="border border-amber-200 bg-amber-50 p-3 text-sm text-amber-700 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-300">{t('game_dev_warning')}</div>
        )}
        {!isGlobalScope && (
          <>
            <div className="text-center">
              <button type="button" onClick={() => setSwitchHelpOpen(true)} className="text-xs text-muted-foreground underline-offset-2 transition-colors hover:text-foreground hover:underline">
                {t('switch_game_q')}
              </button>
            </div>
            <Dialog open={switchHelpOpen} onOpenChange={setSwitchHelpOpen}>
              <DialogContent className="max-w-md">
                <DialogHeader>
                  <DialogTitle>{t('switch_game_title')}</DialogTitle>
                  <DialogDescription className="space-y-3 pt-2 text-left">
                    <span className="block">{t('switch_game_intro').replace('{game}', game.name)}</span>
                    <span className="block border border-border/60 bg-muted/40 p-3 text-foreground">{switchHelpBody}</span>
                  </DialogDescription>
                </DialogHeader>
              </DialogContent>
            </Dialog>
          </>
        )}

        {/* Max-spend cap (required) */}
        {spend && (
          <div className="space-y-1.5">
            <Label htmlFor="spend-limit" className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{t('spend_limit_label')}</Label>
            <div className="relative">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">$</span>
              <Input
                id="spend-limit"
                type="number"
                inputMode="decimal"
                min={spend.min_usd}
                max={spend.max_usd}
                step={0.01}
                value={spendValue}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) => setSpendValue(e.target.value)}
                disabled={loading || switchingAccount}
                className="h-11 pl-7"
              />
            </div>
            <p className={`text-xs ${spendValid ? 'text-muted-foreground' : 'text-destructive'}`}>
              {spendValid ? t('spend_limit_help') : t('spend_limit_invalid')}
            </p>
          </div>
        )}

        {error && (
          <div className="border border-red-200 bg-red-50 p-3 text-sm text-red-600 dark:border-red-900 dark:bg-red-950/40">{error}</div>
        )}

        <div className="flex gap-2.5">
          <Button variant="outline" onClick={handleDeny} disabled={loading || switchingAccount} className="h-11 flex-1">{t('consent_deny')}</Button>
          <Button
            onClick={handleApprove}
            disabled={loading || switchingAccount || !spendValid || (isGlobalScope && !selectedGameId)}
            className="h-11 flex-[1.6]"
          >
            {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}{t('consent_allow')}
          </Button>
        </div>
      </div>
    </AuthShell>
  )
}
