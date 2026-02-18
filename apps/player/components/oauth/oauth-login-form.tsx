"use client"

import { useState, useEffect } from "react"
import { useSignIn, useSignUp } from "@clerk/nextjs"
import { Button } from "@playkit/ui"
import { Input } from "@playkit/ui"
import { InputWithIcon } from "@playkit/ui"
import { Label } from "@playkit/ui"
import { CardAuth, CardContent, CardDescription, CardHeader, CardTitle } from "@playkit/ui"
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@playkit/ui"
import { Loader2, ArrowLeft, Mail, Phone } from "lucide-react"
import { ReadonlyURLSearchParams } from "next/navigation"
import Image from "next/image"
import { useTranslations } from "@/components/oauth/i18n"

function GoogleIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
      <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
      <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
      <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
    </svg>
  )
}

interface GameInfo {
  id: string
  name: string
  icon: string | null
  description: string | null
}

interface OAuthLoginFormProps {
  game: GameInfo
  searchParams: ReadonlyURLSearchParams
}

type AuthStep = "phone" | "email" | "verify-signin" | "verify-signup" | "verify-email-signin" | "verify-email-signup"

export function OAuthLoginForm({ game, searchParams }: OAuthLoginFormProps) {
  const { signIn, setActive } = useSignIn()
  const { signUp, setActive: setActiveSignUp } = useSignUp()
  const { t } = useTranslations()

  const [step, setStep] = useState<AuthStep>("phone")
  const [phoneNumber, setPhoneNumber] = useState("")
  const [email, setEmail] = useState("")
  const [code, setCode] = useState("")
  const [loading, setLoading] = useState(false)
  const [googleLoading, setGoogleLoading] = useState(false)
  const [error, setError] = useState("")
  const [resendCooldown, setResendCooldown] = useState(0)

  const fullPhoneNumber = `+86${phoneNumber}`

  // Countdown effect for resend button
  useEffect(() => {
    let interval: NodeJS.Timeout
    if (resendCooldown > 0) {
      interval = setInterval(() => {
        setResendCooldown((prev) => prev - 1)
      }, 1000)
    }
    return () => {
      if (interval) clearInterval(interval)
    }
  }, [resendCooldown])

  const handleAuthSuccess = async () => {
    // After successful login, refresh the page to trigger OAuth consent flow
    // Use router.refresh() or window.location.reload() to re-check auth state
    window.location.reload()
  }

  const handleGoogleLogin = async () => {
    if (!signIn) return

    setGoogleLoading(true)
    setError("")

    try {
      // Build the redirect URL back to the OAuth authorize page with all params preserved
      const currentUrl = new URL(window.location.href)
      const redirectUrl = currentUrl.toString()

      // Pass redirect_url as query param to sso-callback so it can redirect back
      // after sign-up (Clerk loses redirectUrlComplete for new users)
      const ssoCallbackUrl = `/sso-callback?redirect_url=${encodeURIComponent(redirectUrl)}`

      await signIn.authenticateWithRedirect({
        strategy: "oauth_google",
        redirectUrl: ssoCallbackUrl,
        redirectUrlComplete: redirectUrl,
      })
    } catch (err: any) {
      console.error("Google login error:", err)
      setError(err.errors?.[0]?.message || t('login_google_error'))
      setGoogleLoading(false)
    }
  }

  const handlePhoneSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!signIn || !signUp) return

    if (phoneNumber.length !== 11) {
      setError(t('error_phone_11_digits'))
      return
    }

    if (!phoneNumber.startsWith("1")) {
      setError(t('error_phone_start_with_1'))
      return
    }

    setLoading(true)
    setError("")

    try {
      console.log("Starting authentication flow with phone:", fullPhoneNumber)

      const signUpAttempt = await signUp.create({ phoneNumber: fullPhoneNumber })

      if (signUpAttempt.status === "missing_requirements") {
        await signUp.preparePhoneNumberVerification()
        setStep("verify-signup")
      } else if (signUpAttempt.status === "complete") {
        await setActiveSignUp({ session: signUpAttempt.createdSessionId })
        handleAuthSuccess()
      }
    } catch (signUpError: any) {
      console.log("Sign up failed, checking if user exists:", signUpError)

      const errorMessage = signUpError.errors?.[0]?.message || ""
      const errorCode = signUpError.errors?.[0]?.code || ""

      if (
        errorMessage.includes("phone number is taken") ||
        errorMessage.includes("That phone number is taken") ||
        errorCode === "form_identifier_exists"
      ) {
        console.log("Phone already exists, switching to sign-in flow...")

        try {
          const signInAttempt = await signIn.create({ identifier: fullPhoneNumber })
          console.log("Sign-in attempt created:", signInAttempt.status)

          if (signInAttempt.status === "needs_first_factor") {
            const factors = signInAttempt.supportedFirstFactors || []
            console.log("Available factors:", factors.map(f => f.strategy))
            const phoneFactor = factors.find((f) => f.strategy === "phone_code")

            if (phoneFactor && "phoneNumberId" in phoneFactor) {
              console.log("Preparing phone verification with ID:", phoneFactor.phoneNumberId)
              await signIn.prepareFirstFactor({
                strategy: "phone_code",
                phoneNumberId: phoneFactor.phoneNumberId,
              })
              setStep("verify-signin")
              console.log("✅ Successfully switched to phone sign-in flow")
              return
            } else {
              console.error("Phone factor not found or invalid")
            }
          }
        } catch (signInError: any) {
          console.error("Sign-in attempt failed:", signInError)
          console.error("Error details:", signInError.errors)
        }

        setError(t('error_login_failed'))
      } else {
        setError(errorMessage || t('error_auth_failed'))
      }
    } finally {
      setLoading(false)
    }
  }

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!signIn || !signUp) return

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
    if (!emailRegex.test(email)) {
      setError(t('error_email_invalid'))
      return
    }

    setLoading(true)
    setError("")

    try {
      console.log("Starting authentication flow with email:", email)

      const signUpAttempt = await signUp.create({ emailAddress: email })

      if (signUpAttempt.status === "missing_requirements") {
        await signUp.prepareEmailAddressVerification({ strategy: "email_code" })
        setStep("verify-email-signup")
      } else if (signUpAttempt.status === "complete") {
        await setActiveSignUp({ session: signUpAttempt.createdSessionId })
        handleAuthSuccess()
      }
    } catch (signUpError: any) {
      console.log("Sign up failed, checking if user exists:", signUpError)

      const errorMessage = signUpError.errors?.[0]?.message || ""
      const errorCode = signUpError.errors?.[0]?.code || ""

      if (
        errorMessage.includes("email address is taken") ||
        errorMessage.includes("That email address is taken") ||
        errorCode === "form_identifier_exists"
      ) {
        console.log("Email already exists, switching to sign-in flow...")

        try {
          const signInAttempt = await signIn.create({ identifier: email })

          if (signInAttempt.status === "needs_first_factor") {
            const factors = signInAttempt.supportedFirstFactors || []
            const emailFactor = factors.find((f) => f.strategy === "email_code")

            if (emailFactor && "emailAddressId" in emailFactor) {
              await signIn.prepareFirstFactor({
                strategy: "email_code",
                emailAddressId: emailFactor.emailAddressId,
              })
              setStep("verify-email-signin")
              console.log("✅ Successfully switched to email sign-in flow")
              return
            }
          }
        } catch (signInError) {
          console.error("Sign-in attempt failed:", signInError)
        }

        setError(t('error_login_failed'))
      } else {
        setError(errorMessage || t('error_auth_failed'))
      }
    } finally {
      setLoading(false)
    }
  }

  const handleVerificationSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!signIn || !signUp) return

    if (code.length !== 6) {
      setError(t('error_code_6_digits'))
      return
    }

    setLoading(true)
    setError("")

    try {
      if (step === "verify-signin") {
        const result = await signIn.attemptFirstFactor({ strategy: "phone_code", code })

        if (result.status === "complete") {
          await setActive({ session: result.createdSessionId })
          handleAuthSuccess()
        } else {
          setError(t('error_login_incomplete'))
        }
      } else if (step === "verify-signup") {
        const result = await signUp.attemptPhoneNumberVerification({ code })

        if (result.status === "complete") {
          await setActiveSignUp({ session: result.createdSessionId })
          handleAuthSuccess()
        } else if (result.status === "missing_requirements") {
          setError(t('error_additional_info'))
        }
      } else if (step === "verify-email-signin") {
        const result = await signIn.attemptFirstFactor({ strategy: "email_code", code })

        if (result.status === "complete") {
          await setActive({ session: result.createdSessionId })
          handleAuthSuccess()
        } else {
          setError(t('error_login_incomplete'))
        }
      } else if (step === "verify-email-signup") {
        const result = await signUp.attemptEmailAddressVerification({ code })

        if (result.status === "complete") {
          await setActiveSignUp({ session: result.createdSessionId })
          handleAuthSuccess()
        } else if (result.status === "missing_requirements") {
          setError(t('error_additional_info'))
        }
      }
    } catch (err: any) {
      console.error("Verification error:", err)
      const errorCode = err.errors?.[0]?.code
      if (errorCode === "form_code_incorrect") {
        setError(t('error_code_incorrect'))
      } else {
        setError(err.errors?.[0]?.message || t('error_verification_failed'))
      }
    } finally {
      setLoading(false)
    }
  }

  const resendCode = async () => {
    setLoading(true)
    setError("")

    try {
      if (step === "verify-signin") {
        if (signIn?.supportedFirstFactors) {
          const phoneFactor = signIn.supportedFirstFactors.find((f) => f.strategy === "phone_code")
          if (phoneFactor && "phoneNumberId" in phoneFactor) {
            await signIn.prepareFirstFactor({
              strategy: "phone_code",
              phoneNumberId: phoneFactor.phoneNumberId,
            })
          }
        }
      } else if (step === "verify-email-signin") {
        if (signIn?.supportedFirstFactors) {
          const emailFactor = signIn.supportedFirstFactors.find((f) => f.strategy === "email_code")
          if (emailFactor && "emailAddressId" in emailFactor) {
            await signIn.prepareFirstFactor({
              strategy: "email_code",
              emailAddressId: emailFactor.emailAddressId,
            })
          }
        }
      } else if (step === "verify-signup") {
        await signUp?.preparePhoneNumberVerification()
      } else if (step === "verify-email-signup") {
        await signUp?.prepareEmailAddressVerification({ strategy: "email_code" })
      }

      setResendCooldown(60)
      console.log("✅ Verification code resent successfully")
    } catch (err: any) {
      console.warn("⚠️ Resend code failed:", err)
      setError(err.errors?.[0]?.message || t('error_resend_failed'))
    } finally {
      setLoading(false)
    }
  }

  const handleBack = () => {
    setError("")
    setCode("")
    if (step.startsWith("verify-")) {
      const prevStep = step.includes("email") ? "email" : "phone"
      setStep(prevStep)
    } else if (step === "email") {
      setStep("phone")
    }
  }

  // Phone step - UI Enhanced
  if (step === "phone") {
    return (
      <CardAuth>
        <CardHeader className="space-y-4">
          <div className="flex justify-center">
            {game.icon ? (
              <Image src={game.icon} alt={game.name} width={56} height={56} className="rounded-lg shadow-md" />
            ) : (
              <div className="w-14 h-14 bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center text-white text-2xl font-bold shadow-md">
                {game.name.charAt(0)}
              </div>
            )}
          </div>
          <CardTitle className="text-2xl font-bold text-center">{t('login_phone_title')}</CardTitle>
          <CardDescription className="text-center">
            <span className="font-semibold text-foreground">{game.name}</span> {t('login_uses_playkit')}
          </CardDescription>
        </CardHeader>

        <CardContent>
          <form onSubmit={handlePhoneSubmit} className="space-y-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label htmlFor="phone">{t('login_phone_label')}</Label>
                <Button
                  type="button"
                  variant="link"
                  size="sm"
                  onClick={() => { setStep("email"); setError(""); setCode("") }}
                  disabled={loading}
                  className="text-sm p-0 h-auto transition-colors duration-200"
                >
                  <Mail className="h-4 w-4 mr-1" />
                  {t('login_with_email')}
                </Button>
              </div>
              {/* UI Enhanced: Phone input with country code prefix */}
              <div className="flex">
                <div className="flex items-center px-3 border border-r-0 border-input bg-fill-quaternary text-sm font-medium">
                  +86
                </div>
                <Input
                  id="phone"
                  type="tel"
                  placeholder={t('login_phone_placeholder')}
                  value={phoneNumber}
                  onChange={(e) => {
                    const value = e.target.value.replace(/\D/g, "").slice(0, 11)
                    setPhoneNumber(value)
                  }}
                  required
                  disabled={loading}
                  className="rounded-l-none border-l-0"
                />
              </div>
            </div>

            {error && (
              <div className="text-sm text-red-600 bg-red-50 dark:bg-red-950/50 p-3 border border-red-200 dark:border-red-800">
                {error}
              </div>
            )}

            {/* UI Enhanced: Button with hover effects */}
            <Button
              type="submit"
              className="w-full transition-all duration-200 hover:shadow-md active:scale-[0.98]"
              disabled={loading || phoneNumber.length !== 11}
            >
              {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {t('login_continue')}
            </Button>
          </form>

          {/* UI Enhanced: Divider with better styling */}
          <div className="relative my-6">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-border/50" />
            </div>
            <div className="relative flex justify-center">
              <span className="bg-card px-3 text-xs text-muted-foreground uppercase tracking-wider">
                {t('login_or')}
              </span>
            </div>
          </div>

          {/* UI Enhanced: Google button with hover effects */}
          <Button
            type="button"
            variant="outline"
            className="w-full transition-all duration-200 hover:shadow-md hover:bg-accent/50 active:scale-[0.98]"
            onClick={handleGoogleLogin}
            disabled={googleLoading || loading}
          >
            {googleLoading ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <GoogleIcon className="mr-2 h-4 w-4" />
            )}
            {t('login_with_google')}
          </Button>
        </CardContent>
      </CardAuth>
    )
  }

  // Email step - UI Enhanced
  if (step === "email") {
    return (
      <CardAuth>
        <CardHeader className="space-y-4">
          <div className="flex justify-center">
            {game.icon ? (
              <Image src={game.icon} alt={game.name} width={56} height={56} className="rounded-lg shadow-md" />
            ) : (
              <div className="w-14 h-14 bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center text-white text-2xl font-bold shadow-md">
                {game.name.charAt(0)}
              </div>
            )}
          </div>
          <CardTitle className="text-2xl font-bold text-center">{t('login_email_title')}</CardTitle>
          <CardDescription className="text-center">
            <span className="font-semibold text-foreground">{game.name}</span> {t('login_uses_playkit')}
          </CardDescription>
        </CardHeader>

        <CardContent>
          <form onSubmit={handleEmailSubmit} className="space-y-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label htmlFor="email">{t('login_email_label')}</Label>
                <Button
                  type="button"
                  variant="link"
                  size="sm"
                  onClick={() => { setStep("phone"); setError(""); setCode("") }}
                  disabled={loading}
                  className="text-sm p-0 h-auto transition-colors duration-200"
                >
                  <Phone className="h-4 w-4 mr-1" />
                  {t('login_with_phone')}
                </Button>
              </div>
              {/* UI Enhanced: Email input with icon */}
              <InputWithIcon
                id="email"
                type="email"
                icon={<Mail className="h-4 w-4" />}
                placeholder={t('login_email_placeholder')}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                disabled={loading}
              />
            </div>

            {error && (
              <div className="text-sm text-red-600 bg-red-50 dark:bg-red-950/50 p-3 border border-red-200 dark:border-red-800">
                {error}
              </div>
            )}

            {/* UI Enhanced: Button with hover effects */}
            <Button
              type="submit"
              className="w-full transition-all duration-200 hover:shadow-md active:scale-[0.98]"
              disabled={loading || !email}
            >
              {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {t('login_continue')}
            </Button>
          </form>

          {/* UI Enhanced: Divider with better styling */}
          <div className="relative my-6">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-border/50" />
            </div>
            <div className="relative flex justify-center">
              <span className="bg-card px-3 text-xs text-muted-foreground uppercase tracking-wider">
                {t('login_or')}
              </span>
            </div>
          </div>

          {/* UI Enhanced: Google button with hover effects */}
          <Button
            type="button"
            variant="outline"
            className="w-full transition-all duration-200 hover:shadow-md hover:bg-accent/50 active:scale-[0.98]"
            onClick={handleGoogleLogin}
            disabled={googleLoading || loading}
          >
            {googleLoading ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <GoogleIcon className="mr-2 h-4 w-4" />
            )}
            {t('login_with_google')}
          </Button>
        </CardContent>
      </CardAuth>
    )
  }

  // Verification step - UI Enhanced
  if (step.startsWith("verify-")) {
    const isEmailVerification = step.includes("email")
    const targetInfo = isEmailVerification
      ? email.replace(/(.{2}).*(@.*)/, '$1****$2')
      : fullPhoneNumber.replace(/(\+86)(\d{3})\d{4}(\d{4})/, '$1$2****$3')

    return (
      <CardAuth>
        <CardHeader className="space-y-2">
          <CardTitle className="text-2xl font-bold text-center">{t('verify_title')}</CardTitle>
          <CardDescription className="text-center">
            {t('verify_code_sent_to')} <span className="font-medium text-foreground">{targetInfo}</span>
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          <Button
            variant="ghost"
            size="sm"
            onClick={handleBack}
            disabled={loading}
            className="p-0 h-auto text-muted-foreground hover:text-foreground transition-colors duration-200"
          >
            <ArrowLeft className="h-4 w-4 mr-1" />
            {t('verify_back')}
          </Button>

          <form onSubmit={handleVerificationSubmit} className="space-y-6">
            <div className="space-y-3">
              <Label className="text-center block">{t('verify_code_label')}</Label>
              {/* UI Enhanced: OTP with beautified slots */}
              <div className="flex justify-center">
                <InputOTP maxLength={6} value={code} onChange={setCode}>
                  <InputOTPGroup>
                    <InputOTPSlot index={0} />
                    <InputOTPSlot index={1} />
                    <InputOTPSlot index={2} />
                    <InputOTPSlot index={3} />
                    <InputOTPSlot index={4} />
                    <InputOTPSlot index={5} />
                  </InputOTPGroup>
                </InputOTP>
              </div>
            </div>

            {error && (
              <div className="text-sm text-red-600 bg-red-50 dark:bg-red-950/50 p-3 border border-red-200 dark:border-red-800">
                {error}
              </div>
            )}

            {/* UI Enhanced: Button with hover effects */}
            <Button
              type="submit"
              className="w-full transition-all duration-200 hover:shadow-md active:scale-[0.98]"
              disabled={loading || code.length !== 6}
            >
              {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {step.includes("signin") ? t('verify_signin_button') : t('verify_signup_button')}
            </Button>

            <div className="text-center">
              <Button
                type="button"
                variant="link"
                size="sm"
                onClick={resendCode}
                disabled={loading || resendCooldown > 0}
                className="text-sm transition-colors duration-200"
              >
                {resendCooldown > 0
                  ? `${t('verify_resend_countdown')} (${resendCooldown}s)`
                  : t('verify_resend')}
              </Button>
            </div>
          </form>
        </CardContent>
      </CardAuth>
    )
  }

  return null
}
