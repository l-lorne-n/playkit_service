"use client"

import { Suspense, useEffect } from "react"
import { useClerk } from "@clerk/nextjs"
import { useRouter, useSearchParams } from "next/navigation"
import { Loader2 } from "lucide-react"
import { useTranslations } from "@/components/oauth/i18n"
import { safeRedirectUrl } from "@/components/auth/redirect"

export const dynamic = "force-dynamic"

/**
 * OAuth (Google) return handler. `authenticateWithRedirect` bounces the browser
 * here; Clerk finishes the transfer and then navigates to the `redirectUrlComplete`
 * captured at the start of the flow. We additionally pass a validated
 * `redirect_url` (when present) so the user lands back at the consumer app.
 */
function SSOCallback() {
  const { handleRedirectCallback } = useClerk()
  const router = useRouter()
  const searchParams = useSearchParams()
  const { t } = useTranslations()

  useEffect(() => {
    const run = async () => {
      try {
        const target = safeRedirectUrl(searchParams.get("redirect_url"))
        await handleRedirectCallback({
          afterSignInUrl: target,
          afterSignUpUrl: target,
        })
      } catch {
        router.push("/")
      }
    }
    void run()
  }, [handleRedirectCallback, router, searchParams])

  return (
    <div className="flex min-h-screen items-center justify-center bg-background">
      <div className="space-y-4 text-center">
        <Loader2 className="mx-auto h-8 w-8 animate-spin text-primary" />
        <p className="text-muted-foreground">{t("sso_completing_login")}</p>
      </div>
    </div>
  )
}

export default function SSOCallbackPage() {
  return (
    <Suspense>
      <SSOCallback />
    </Suspense>
  )
}
