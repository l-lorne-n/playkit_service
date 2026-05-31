"use client"

import { useState, useEffect, useRef, type FormEvent } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import Link from "next/link"
import { useSignIn } from "@clerk/nextjs"
import {
  Button, Input, Label, InputOTP, InputOTPGroup, InputOTPSlot,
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
 * Single-input, progressive sign-in built on the Clerk v6 classic API:
 *   1. handle (phone / email) → `signIn.create({ identifier })`
 *   2. inspect `supportedFirstFactors`:
 *        - OTP (phone_code / email_code) → prepareFirstFactor → code step
 *        - else password → password step
 * Plus Google SSO and passkey on the handle step. After a complete sign-in we
 * honor `?redirect_url=` (validated against the playkit.ai trust boundary).
 */
export function SignInForm({ initialHandle }: SignInFormProps) {
  const { t } = useTranslations()
  const router = useRouter()
  const searchParams = useSearchParams()
  const { isLoaded, signIn, setActive } = useSignIn()

  const [step, setStep] = useState<"handle" | "code" | "password">("handle")
  const [handle, setHandle] = useState(initialHandle ?? searchParams.get("identifier") ?? "")
  const [resolvedIdentifier, setResolvedIdentifier] = useState("")
  const [password, setPassword] = useState("")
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
  const [hasOtp, setHasOtp] = useState(false)
  const tickRef = useRef<ReturnType<typeof setInterval> | null>(null)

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

  /** Find the OTP factor matching `strategy` and return its id (phone/email). */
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

  // Step 1: create(), inspect factors, branch to code or password.
  async function onSubmitHandle(e: FormEvent) {
    e.preventDefault()
    if (!isLoaded || !signIn || submitting) return

    const detected = detectIdentifier(handle)
    if (detected.kind === "invalidPhone") { setError(t("auth_error_invalid_phone")); return }
    if (detected.kind === "invalid") { setError(t("auth_error_identifier_format")); return }

    setSubmitting(true)
    setError(null)
    try {
      await signIn.create({ identifier: detected.value })
      setResolvedIdentifier(detected.value)

      const strategies = new Set((signIn.supportedFirstFactors ?? []).map((f) => f.strategy))
      const otpAvailable = strategies.has("phone_code") || strategies.has("email_code")
      const pwAvailable = strategies.has("password")
      setHasOtp(otpAvailable)
      setHasPassword(pwAvailable)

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

      if (pwAvailable) { setStep("password"); setSubmitting(false); return }

      setError(t("auth_error_no_strategy"))
      setSubmitting(false)
    } catch (err) {
      setError(t(mapSignInError(firstClerkError(err))))
      setSubmitting(false)
    }
  }

  async function onSubmitCode(e?: FormEvent) {
    e?.preventDefault()
    if (!signIn || submitting || code.length < 6 || !activeOtp) return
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

  async function onSubmitPassword(e: FormEvent) {
    e.preventDefault()
    if (!signIn || submitting || !password) return
    setSubmitting(true)
    setError(null)
    try {
      const result = await signIn.attemptFirstFactor({ strategy: "password", password })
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
    if (!signIn || passkeyLoading) return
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

  function onBackToHandle() {
    setStep("handle")
    setCode("")
    setPassword("")
    setError(null)
    setActiveOtp(null)
    setOtpFactorId("")
    setResendIn(0)
    setResolvedIdentifier("")
    if (tickRef.current) clearInterval(tickRef.current)
  }

  async function onSwitchToCode() {
    if (!signIn) return
    const strategies = new Set((signIn.supportedFirstFactors ?? []).map((f) => f.strategy))
    const strategy: OtpStrategy = strategies.has("phone_code") ? "phone_code" : "email_code"
    const factorId = otpFactorIdFor(strategy)
    if (!factorId) return
    setSubmitting(true)
    setError(null)
    try {
      await prepareOtp(strategy, factorId)
      setActiveOtp(strategy)
      setOtpFactorId(factorId)
      setPassword("")
      startCooldown()
      setStep("code")
      setSubmitting(false)
    } catch (err) {
      setError(t(mapSignInError(firstClerkError(err))))
      setSubmitting(false)
    }
  }

  // -------- Step: code --------
  if (step === "code") {
    return (
      <form onSubmit={onSubmitCode} className="space-y-4">
        <Button type="button" variant="ghost" size="sm" onClick={onBackToHandle} disabled={submitting} className="p-0 h-auto text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-4 w-4 mr-1" />{t("verify_back")}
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
        <Button type="submit" className="w-full" disabled={submitting || code.length < 6}>
          {submitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
          {submitting ? t("auth_submitting") : t("verify_signin_button")}
        </Button>
        <div className="flex items-center justify-between text-xs">
          {hasPassword ? (
            <button type="button" onClick={() => { setStep("password"); setCode(""); setError(null) }} className="text-muted-foreground hover:text-foreground transition-colors">
              {t("auth_use_password")}
            </button>
          ) : <span />}
          <button type="button" onClick={onResend} disabled={resendIn > 0} className="text-muted-foreground hover:text-foreground disabled:opacity-50 transition-colors">
            {resendIn > 0 ? `${t("verify_resend_countdown")} (${resendIn}s)` : t("verify_resend")}
          </button>
        </div>
      </form>
    )
  }

  // -------- Step: password --------
  if (step === "password") {
    return (
      <form onSubmit={onSubmitPassword} className="space-y-4">
        <Button type="button" variant="ghost" size="sm" onClick={onBackToHandle} disabled={submitting} className="p-0 h-auto text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-4 w-4 mr-1" />{t("verify_back")}
        </Button>
        <div className="text-center text-sm text-muted-foreground">{resolvedIdentifier}</div>
        <div className="space-y-2">
          <Label htmlFor="password">{t("auth_password_label")}</Label>
          <div className="relative">
            <Input id="password" type={showPassword ? "text" : "password"} autoComplete="current-password" required autoFocus value={password} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setPassword(e.target.value)} disabled={submitting} className="pr-16" />
            <button type="button" onClick={() => setShowPassword((v) => !v)} className="absolute right-2 top-1/2 -translate-y-1/2 text-xs text-muted-foreground hover:text-foreground flex items-center gap-1">
              {showPassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              {showPassword ? t("auth_password_hide") : t("auth_password_show")}
            </button>
          </div>
        </div>
        {error ? <p className="text-sm text-destructive">{error}</p> : null}
        <Button type="submit" className="w-full" disabled={submitting || !password}>
          {submitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
          {submitting ? t("auth_submitting") : t("auth_password_submit")}
        </Button>
        {hasOtp ? (
          <div className="text-center">
            <button type="button" onClick={onSwitchToCode} disabled={submitting} className="text-xs text-muted-foreground hover:text-foreground transition-colors">
              {t("auth_use_code")}
            </button>
          </div>
        ) : null}
      </form>
    )
  }

  // -------- Step: handle --------
  return (
    <div className="space-y-4">
      <form onSubmit={onSubmitHandle} className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="identifier">{t("auth_handle_label")}</Label>
          <Input id="identifier" name="identifier" type="text" autoComplete="username webauthn" autoCapitalize="off" spellCheck={false} required autoFocus placeholder={t("auth_handle_placeholder")} value={handle} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setHandle(e.target.value)} disabled={submitting} />
          <p className="text-xs text-muted-foreground">{t("auth_handle_helper")}</p>
        </div>
        {error ? <p className="text-sm text-destructive">{error}</p> : null}
        <Button type="submit" className="w-full" disabled={submitting || !handle.trim()}>
          {submitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
          {submitting ? t("auth_submitting") : t("login_continue")}
        </Button>
      </form>
      <SocialButtons onGoogle={onGoogle} googleLoading={googleLoading} disabled={submitting} onPasskey={onPasskey} passkeyLoading={passkeyLoading} />
    </div>
  )
}
