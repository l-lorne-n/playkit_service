"use client"

import { useState, useEffect, useRef, type FormEvent } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { useSignUp, useSignIn } from "@clerk/nextjs"
import {
  Button, Input, Label, InputOTP, InputOTPGroup, InputOTPSlot,
} from "@playkit/ui"
import { Loader2, ArrowLeft } from "lucide-react"
import { useTranslations } from "@/components/oauth/i18n"
import { detectIdentifier } from "./detect-identifier"
import { firstClerkError, mapSignUpError, mapSignInError, isIdentifierExists } from "./clerk-error"
import { safeRedirectUrl } from "./redirect"
import { SocialButtons } from "./social-buttons"

const RESEND_COOLDOWN_SECONDS = 30
type OtpStrategy = "phone_code" | "email_code"

/**
 * Passwordless sign-up via a single handle input (phone / email):
 *   phone/email → `signUp.create` → send OTP → verify → finalize.
 * When the identifier already exists we transparently pivot to a sign-in OTP on
 * the same handle. If the existing account has no OTP (password-only), we bounce
 * to /sign-in with the handle prefilled. Google SSO is available on the first step.
 */
export function SignUpForm() {
  const { t } = useTranslations()
  const router = useRouter()
  const searchParams = useSearchParams()
  const { isLoaded, signUp, setActive } = useSignUp()
  const { signIn } = useSignIn()

  const [step, setStep] = useState<"credentials" | "verify">("credentials")
  // 'signUp' = freshly created account; 'signIn' = pivoted to an existing one.
  const [intent, setIntent] = useState<"signUp" | "signIn">("signUp")
  const [handle, setHandle] = useState("")
  const [channel, setChannel] = useState<OtpStrategy>("phone_code")
  const [otpFactorId, setOtpFactorId] = useState<string>("")
  const [resolvedTarget, setResolvedTarget] = useState("")
  const [code, setCode] = useState("")
  const [submitting, setSubmitting] = useState(false)
  const [googleLoading, setGoogleLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [resendIn, setResendIn] = useState(0)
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

  async function sendSignUpCode(kind: OtpStrategy) {
    if (!signUp) return
    if (kind === "phone_code") await signUp.preparePhoneNumberVerification()
    else await signUp.prepareEmailAddressVerification({ strategy: "email_code" })
  }

  /** Pivot to sign-in when the identifier already exists. */
  async function pivotToSignIn(identifier: string, preferred: OtpStrategy): Promise<boolean> {
    if (!signIn) { setError(t("error_auth_failed")); return false }
    // Read factors from the create() return value — the hook's `signIn` is stale
    // here and only lists identifier-free strategies (oauth/passkey).
    const inAttempt = await signIn.create({ identifier })
    const factors = inAttempt.supportedFirstFactors ?? []
    const strategies = new Set(factors.map((f) => f.strategy))
    const otpStrategy: OtpStrategy | null = strategies.has(preferred)
      ? preferred
      : strategies.has("phone_code") ? "phone_code" : strategies.has("email_code") ? "email_code" : null
    if (!otpStrategy) {
      // Account exists but has no OTP — finish on the password sign-in page.
      router.push(`/sign-in?identifier=${encodeURIComponent(identifier)}`)
      return true
    }
    const factor = factors.find((f) => f.strategy === otpStrategy) as
      | { phoneNumberId?: string; emailAddressId?: string }
      | undefined
    const factorId = otpStrategy === "phone_code" ? factor?.phoneNumberId : factor?.emailAddressId
    if (!factorId) { setError(t("auth_error_no_strategy")); return false }
    if (otpStrategy === "phone_code") await signIn.prepareFirstFactor({ strategy: "phone_code", phoneNumberId: factorId })
    else await signIn.prepareFirstFactor({ strategy: "email_code", emailAddressId: factorId })
    setIntent("signIn")
    setChannel(otpStrategy)
    setOtpFactorId(factorId)
    setResolvedTarget(identifier)
    startCooldown()
    setStep("verify")
    return true
  }

  async function onSubmitCredentials(e: FormEvent) {
    e.preventDefault()
    if (!isLoaded || !signUp || !setActive || submitting) return

    const detected = detectIdentifier(handle)
    if (detected.kind === "invalidPhone") { setError(t("auth_error_invalid_phone")); return }
    if (detected.kind === "invalid") { setError(t("auth_error_identifier_format")); return }

    setSubmitting(true)
    setError(null)
    const preferredOtp: OtpStrategy = detected.kind === "phone" ? "phone_code" : "email_code"
    try {
      const created = detected.kind === "phone"
        ? await signUp.create({ phoneNumber: detected.value })
        : await signUp.create({ emailAddress: detected.value })

      setResolvedTarget(detected.value)

      if (created.status === "complete") {
        await setActive({ session: created.createdSessionId })
        navigateAfterAuth()
        return
      }

      setIntent("signUp")
      setChannel(preferredOtp)
      await sendSignUpCode(preferredOtp)
      startCooldown()
      setStep("verify")
      setSubmitting(false)
    } catch (err) {
      const clerkErr = firstClerkError(err)
      if (isIdentifierExists(clerkErr)) {
        try {
          const ok = await pivotToSignIn(detected.value, preferredOtp)
          setSubmitting(false)
          if (!ok) return
          return
        } catch (pivotErr) {
          setError(t(mapSignInError(firstClerkError(pivotErr))))
          setSubmitting(false)
          return
        }
      }
      setError(t(mapSignUpError(clerkErr)))
      setSubmitting(false)
    }
  }

  async function onSubmitVerify(e?: FormEvent) {
    e?.preventDefault()
    if (submitting || code.length < 6) return
    setSubmitting(true)
    setError(null)
    try {
      if (intent === "signIn") {
        if (!signIn || !setActive) { setError(t("error_auth_failed")); setSubmitting(false); return }
        const result = await signIn.attemptFirstFactor({ strategy: channel, code })
        if (result.status === "complete") {
          await setActive({ session: result.createdSessionId })
          navigateAfterAuth()
        } else { setError(t("error_login_incomplete")); setSubmitting(false) }
        return
      }

      if (!signUp || !setActive) { setError(t("error_auth_failed")); setSubmitting(false); return }
      const result = channel === "phone_code"
        ? await signUp.attemptPhoneNumberVerification({ code })
        : await signUp.attemptEmailAddressVerification({ code })
      if (result.status === "complete") {
        await setActive({ session: result.createdSessionId })
        navigateAfterAuth()
      } else { setError(t("error_additional_info")); setSubmitting(false) }
    } catch (err) {
      const mapped = intent === "signIn" ? mapSignInError(firstClerkError(err)) : mapSignUpError(firstClerkError(err))
      setError(t(mapped))
      setSubmitting(false)
    }
  }

  async function onGoogle() {
    if (!signUp || googleLoading) return
    setGoogleLoading(true)
    setError(null)
    try {
      // Thread the validated target into the callback URL (see sign-in-form).
      const target = safeRedirectUrl(searchParams.get("redirect_url"))
      await signUp.authenticateWithRedirect({
        strategy: "oauth_google",
        redirectUrl: `/sso-callback?redirect_url=${encodeURIComponent(target)}`,
        redirectUrlComplete: target,
      })
    } catch (err) {
      setError(t(mapSignUpError(firstClerkError(err))))
      setGoogleLoading(false)
    }
  }

  async function onResend() {
    if (resendIn > 0) return
    setError(null)
    try {
      if (intent === "signIn") {
        if (!signIn || !otpFactorId) return
        if (channel === "phone_code") await signIn.prepareFirstFactor({ strategy: "phone_code", phoneNumberId: otpFactorId })
        else await signIn.prepareFirstFactor({ strategy: "email_code", emailAddressId: otpFactorId })
      } else {
        await sendSignUpCode(channel)
      }
      startCooldown()
    } catch (err) {
      setError(t(mapSignUpError(firstClerkError(err))))
    }
  }

  function onEditIdentifier() {
    setStep("credentials")
    setCode("")
    setError(null)
    setResendIn(0)
    setIntent("signUp")
    if (tickRef.current) clearInterval(tickRef.current)
  }

  if (step === "verify") {
    return (
      <form onSubmit={onSubmitVerify} className="space-y-4">
        <Button type="button" variant="ghost" size="sm" onClick={onEditIdentifier} disabled={submitting} className="p-0 h-auto text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-4 w-4 mr-1" />{t("verify_back")}
        </Button>
        <div className="text-center text-sm text-muted-foreground">
          {t("verify_code_sent_to")} <span className="font-medium text-foreground">{resolvedTarget}</span>
        </div>
        <div className="flex justify-center">
          <InputOTP maxLength={6} value={code} onChange={setCode} disabled={submitting} onComplete={() => onSubmitVerify()} autoFocus>
            <InputOTPGroup>
              <InputOTPSlot index={0} /><InputOTPSlot index={1} /><InputOTPSlot index={2} />
              <InputOTPSlot index={3} /><InputOTPSlot index={4} /><InputOTPSlot index={5} />
            </InputOTPGroup>
          </InputOTP>
        </div>
        {error ? <p className="text-center text-sm text-destructive">{error}</p> : null}
        <Button type="submit" className="h-11 w-full" disabled={submitting || code.length < 6}>
          {submitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
          {submitting ? t("auth_submitting") : (intent === "signIn" ? t("verify_signin_button") : t("verify_signup_button"))}
        </Button>
        <div className="text-center">
          <button type="button" onClick={onResend} disabled={resendIn > 0} className="text-xs text-muted-foreground hover:text-foreground disabled:opacity-50 transition-colors">
            {resendIn > 0 ? `${t("verify_resend_countdown")} (${resendIn}s)` : t("verify_resend")}
          </button>
        </div>
      </form>
    )
  }

  return (
    <div className="space-y-4">
      <form onSubmit={onSubmitCredentials} className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="identifier">{t("auth_handle_label")}</Label>
          <Input id="identifier" name="identifier" type="text" autoComplete="username" autoCapitalize="off" spellCheck={false} required autoFocus placeholder={t("auth_handle_placeholder")} value={handle} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setHandle(e.target.value)} disabled={submitting} className="h-11" />
          <p className="text-xs text-muted-foreground">{t("auth_handle_helper")}</p>
        </div>
        {error ? <p className="text-sm text-destructive">{error}</p> : null}
        <Button type="submit" className="h-11 w-full" disabled={submitting || !handle.trim()}>
          {submitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
          {submitting ? t("auth_submitting") : t("login_continue")}
        </Button>
      </form>
      <SocialButtons onGoogle={onGoogle} googleLoading={googleLoading} disabled={submitting} />
    </div>
  )
}
