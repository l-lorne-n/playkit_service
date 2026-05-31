"use client"

import { useState, useEffect, useRef, type FormEvent } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { useSignIn } from "@clerk/nextjs"
import {
  Button, Input, Label, InputOTP, InputOTPGroup, InputOTPSlot, cn,
} from "@playkit/ui"
import { Loader2, ArrowLeft, Eye, EyeOff } from "lucide-react"
import { useTranslations } from "@/components/oauth/i18n"
import { detectIdentifier } from "./detect-identifier"
import { firstClerkError, mapSignInError } from "./clerk-error"
import { safeRedirectUrl } from "./redirect"
import { SocialButtons } from "./social-buttons"

const RESEND_COOLDOWN_SECONDS = 30
type OtpStrategy = "phone_code" | "email_code"

interface SignInFormProps {
  /** Pre-filled handle (e.g. when sign-up pivots a password-only account here). */
  initialHandle?: string
}

/**
 * Single-screen sign-in built on the Clerk v6 classic API. The handle field is
 * paired with a collapsible password field that auto-expands when a password
 * manager autofills it (mirrors Clerk's hosted widget). On submit:
 *   - password filled → `signIn.create({ identifier, password })`
 *   - password empty  → `signIn.create({ identifier })`, inspect factors, send an
 *     OTP (phone/email code) → code step; if the account is password-only we
 *     reveal the password field inline.
 * Plus Google SSO and passkey. After completion we honor a validated `?redirect_url=`.
 */
export function SignInForm({ initialHandle }: SignInFormProps) {
  const { t } = useTranslations()
  const router = useRouter()
  const searchParams = useSearchParams()
  const { isLoaded, signIn, setActive } = useSignIn()

  const [step, setStep] = useState<"handle" | "code">("handle")
  const [handle, setHandle] = useState(initialHandle ?? searchParams.get("identifier") ?? "")
  const [resolvedIdentifier, setResolvedIdentifier] = useState("")
  const [password, setPassword] = useState("")
  const [pwExpanded, setPwExpanded] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [code, setCode] = useState("")
  const [submitting, setSubmitting] = useState(false)
  const [googleLoading, setGoogleLoading] = useState(false)
  const [passkeyLoading, setPasskeyLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [resendIn, setResendIn] = useState(0)
  const [activeOtp, setActiveOtp] = useState<OtpStrategy | null>(null)
  const [otpFactorId, setOtpFactorId] = useState<string>("")
  const [hasPassword, setHasPassword] = useState(false)
  const tickRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const passwordRef = useRef<HTMLInputElement | null>(null)

  function startCooldown() {
    setResendIn(RESEND_COOLDOWN_SECONDS)
    if (tickRef.current) clearInterval(tickRef.current)
    tickRef.current = setInterval(() => {
      setResendIn((s) => {
        if (s <= 1) {
          if (tickRef.current) clearInterval(tickRef.current)
          return 0
        }
        return s - 1
      })
    }, 1000)
  }

  useEffect(() => () => { if (tickRef.current) clearInterval(tickRef.current) }, [])

  function navigateAfterAuth() {
    const target = safeRedirectUrl(searchParams.get("redirect_url"))
    if (/^https?:\/\//i.test(target)) window.location.assign(target)
    else router.push(target)
  }

  function otpFactorIdFor(strategy: OtpStrategy): string | null {
    const factors = signIn?.supportedFirstFactors ?? []
    const f = factors.find((x) => x.strategy === strategy) as
      | { phoneNumberId?: string; emailAddressId?: string }
      | undefined
    if (!f) return null
    return strategy === "phone_code" ? f.phoneNumberId ?? null : f.emailAddressId ?? null
  }

  async function prepareOtp(strategy: OtpStrategy, factorId: string) {
    if (!signIn) return
    if (strategy === "phone_code") {
      await signIn.prepareFirstFactor({ strategy: "phone_code", phoneNumberId: factorId })
    } else {
      await signIn.prepareFirstFactor({ strategy: "email_code", emailAddressId: factorId })
    }
  }

  function expandPassword() {
    setPwExpanded(true)
    setTimeout(() => passwordRef.current?.focus(), 60)
  }

  async function onSubmitHandle(e: FormEvent) {
    e.preventDefault()
    if (!isLoaded || !signIn || !setActive || submitting) return

    const detected = detectIdentifier(handle)
    if (detected.kind === "invalidPhone") { setError(t("auth_error_invalid_phone")); return }
    if (detected.kind === "invalid") { setError(t("auth_error_identifier_format")); return }

    setSubmitting(true)
    setError(null)
    try {
      // Password path — one-call sign-in.
      if (password) {
        const result = await signIn.create({ identifier: detected.value, password })
        if (result.status === "complete") {
          await setActive({ session: result.createdSessionId })
          navigateAfterAuth()
        } else {
          setError(t("error_login_incomplete"))
          setSubmitting(false)
        }
        return
      }

      // Passwordless path — inspect factors and prefer an OTP channel.
      await signIn.create({ identifier: detected.value })
      setResolvedIdentifier(detected.value)

      const strategies = new Set((signIn.supportedFirstFactors ?? []).map((f) => f.strategy))
      const pwAvailable = strategies.has("password")
      setHasPassword(pwAvailable)
      const otpAvailable = strategies.has("phone_code") || strategies.has("email_code")

      if (otpAvailable) {
        const preferred: OtpStrategy = detected.kind === "phone" ? "phone_code" : "email_code"
        const otpStrategy: OtpStrategy = strategies.has(preferred)
          ? preferred
          : strategies.has("phone_code") ? "phone_code" : "email_code"
        const factorId = otpFactorIdFor(otpStrategy)
        if (!factorId) { setError(t("auth_error_no_strategy")); setSubmitting(false); return }
        await prepareOtp(otpStrategy, factorId)
        setActiveOtp(otpStrategy)
        setOtpFactorId(factorId)
        startCooldown()
        setStep("code")
        setSubmitting(false)
        return
      }

      if (pwAvailable) {
        // Password-only account: reveal the field inline and ask for it.
        expandPassword()
        setSubmitting(false)
        return
      }

      setError(t("auth_error_no_strategy"))
      setSubmitting(false)
    } catch (err) {
      setError(t(mapSignInError(firstClerkError(err))))
      setSubmitting(false)
    }
  }

  async function onSubmitCode(e?: FormEvent) {
    e?.preventDefault()
    if (!signIn || !setActive || submitting || code.length < 6 || !activeOtp) return
    setSubmitting(true)
    setError(null)
    try {
      const result = await signIn.attemptFirstFactor({ strategy: activeOtp, code })
      if (result.status === "complete") {
        await setActive({ session: result.createdSessionId })
        navigateAfterAuth()
      } else {
        setError(t("error_login_incomplete"))
        setSubmitting(false)
      }
    } catch (err) {
      setError(t(mapSignInError(firstClerkError(err))))
      setSubmitting(false)
    }
  }

  async function onGoogle() {
    if (!signIn || googleLoading) return
    setGoogleLoading(true)
    setError(null)
    try {
      // Thread the validated target into the callback URL: Clerk's OAuth return
      // carries only its own params, so /sso-callback can't otherwise recover
      // where to send the user back to.
      const target = safeRedirectUrl(searchParams.get("redirect_url"))
      await signIn.authenticateWithRedirect({
        strategy: "oauth_google",
        redirectUrl: `/sso-callback?redirect_url=${encodeURIComponent(target)}`,
        redirectUrlComplete: target,
      })
    } catch (err) {
      setError(t(mapSignInError(firstClerkError(err))))
      setGoogleLoading(false)
    }
  }

  async function onPasskey() {
    if (!signIn || !setActive || passkeyLoading) return
    setPasskeyLoading(true)
    setError(null)
    try {
      const result = await signIn.authenticateWithPasskey()
      if (result.status === "complete") {
        await setActive({ session: result.createdSessionId })
        navigateAfterAuth()
      } else {
        setError(t("auth_passkey_error"))
        setPasskeyLoading(false)
      }
    } catch {
      setError(t("auth_passkey_error"))
      setPasskeyLoading(false)
    }
  }

  async function onResend() {
    if (!signIn || resendIn > 0 || !activeOtp || !otpFactorId) return
    setError(null)
    try {
      await prepareOtp(activeOtp, otpFactorId)
      startCooldown()
    } catch (err) {
      setError(t(mapSignInError(firstClerkError(err))))
    }
  }

  function onBackToHandle(revealPassword = false) {
    setStep("handle")
    setCode("")
    setError(null)
    setActiveOtp(null)
    setOtpFactorId("")
    setResendIn(0)
    if (revealPassword) expandPassword()
    if (tickRef.current) clearInterval(tickRef.current)
  }

  // -------- Step: code --------
  if (step === "code") {
    return (
      <form onSubmit={onSubmitCode} className="space-y-4">
        <Button type="button" variant="ghost" size="sm" onClick={() => onBackToHandle()} disabled={submitting} className="h-auto p-0 text-muted-foreground hover:text-foreground">
          <ArrowLeft className="mr-1 h-4 w-4" />{t("verify_back")}
        </Button>
        <div className="text-center text-sm text-muted-foreground">
          {t("verify_code_sent_to")} <span className="font-medium text-foreground">{resolvedIdentifier}</span>
        </div>
        <div className="flex justify-center">
          <InputOTP maxLength={6} value={code} onChange={setCode} disabled={submitting} onComplete={() => onSubmitCode()} autoFocus>
            <InputOTPGroup>
              <InputOTPSlot index={0} /><InputOTPSlot index={1} /><InputOTPSlot index={2} />
              <InputOTPSlot index={3} /><InputOTPSlot index={4} /><InputOTPSlot index={5} />
            </InputOTPGroup>
          </InputOTP>
        </div>
        {error ? <p className="text-center text-sm text-destructive">{error}</p> : null}
        <Button type="submit" className="h-11 w-full" disabled={submitting || code.length < 6}>
          {submitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
          {submitting ? t("auth_submitting") : t("verify_signin_button")}
        </Button>
        <div className="flex items-center justify-between text-xs">
          {hasPassword ? (
            <button type="button" onClick={() => onBackToHandle(true)} className="text-muted-foreground transition-colors hover:text-foreground">
              {t("auth_use_password")}
            </button>
          ) : <span />}
          <button type="button" onClick={onResend} disabled={resendIn > 0} className="text-muted-foreground transition-colors hover:text-foreground disabled:opacity-50">
            {resendIn > 0 ? `${t("verify_resend_countdown")} (${resendIn}s)` : t("verify_resend")}
          </button>
        </div>
      </form>
    )
  }

  // -------- Step: handle (identifier + collapsible password) --------
  return (
    <div className="space-y-4">
      <form onSubmit={onSubmitHandle} className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="identifier">{t("auth_handle_label")}</Label>
          <Input
            id="identifier" name="identifier" type="text" autoComplete="username" autoCapitalize="off"
            spellCheck={false} required autoFocus placeholder={t("auth_handle_placeholder")} value={handle}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => setHandle(e.target.value)}
            disabled={submitting} className="h-11"
          />
          {!pwExpanded ? <p className="text-xs text-muted-foreground">{t("auth_handle_helper")}</p> : null}
        </div>

        {/* Password field — always in the DOM so password managers can autofill
            it; collapsed until expanded by autofill, typing, or the toggle. */}
        <div className={cn("grid transition-all duration-200", pwExpanded ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0")}>
          <div className="overflow-hidden">
            <div className="space-y-2 pb-1">
              <Label htmlFor="password">{t("auth_password_label")}</Label>
              <div className="relative">
                <Input
                  ref={passwordRef}
                  id="password" name="password" type={showPassword ? "text" : "password"}
                  autoComplete="current-password" value={password}
                  onChange={(e: React.ChangeEvent<HTMLInputElement>) => { setPassword(e.target.value); if (e.target.value) setPwExpanded(true) }}
                  onAnimationStart={(e: React.AnimationEvent<HTMLInputElement>) => { if (e.animationName === "onAutoFillStart") setPwExpanded(true) }}
                  disabled={submitting} className="h-11 pr-16" tabIndex={pwExpanded ? 0 : -1}
                />
                <button type="button" onClick={() => setShowPassword((v) => !v)} className="absolute right-2 top-1/2 flex -translate-y-1/2 items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
                  {showPassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  {showPassword ? t("auth_password_hide") : t("auth_password_show")}
                </button>
              </div>
            </div>
          </div>
        </div>

        {error ? <p className="text-sm text-destructive">{error}</p> : null}

        <Button type="submit" className="h-11 w-full" disabled={submitting || !handle.trim()}>
          {submitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
          {submitting ? t("auth_submitting") : t("login_continue")}
        </Button>

        <div className="text-center">
          <button
            type="button"
            onClick={() => { if (pwExpanded) { setPwExpanded(false); setPassword("") } else { expandPassword() } }}
            className="text-xs text-muted-foreground transition-colors hover:text-foreground"
          >
            {pwExpanded ? t("auth_use_code") : t("auth_use_password")}
          </button>
        </div>
      </form>

      <SocialButtons onGoogle={onGoogle} googleLoading={googleLoading} disabled={submitting} onPasskey={onPasskey} passkeyLoading={passkeyLoading} />
    </div>
  )
}
