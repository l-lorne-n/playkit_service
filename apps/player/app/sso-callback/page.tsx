"use client"

import { useEffect } from "react"
import { useClerk } from "@clerk/nextjs"
import { useRouter, useSearchParams } from "next/navigation"
import { Loader2 } from "lucide-react"
import { useTranslations } from "@/components/oauth/i18n"

export default function SSOCallbackPage() {
  const { handleRedirectCallback } = useClerk()
  const router = useRouter()
  const searchParams = useSearchParams()
  const { t } = useTranslations()

  useEffect(() => {
    const handleCallback = async () => {
      try {
        const redirectUrl = searchParams.get("redirect_url") || "/"
        await handleRedirectCallback({
          afterSignInUrl: redirectUrl,
          afterSignUpUrl: redirectUrl,
        })
      } catch (error) {
        console.error("SSO callback error:", error)
        router.push("/")
      }
    }

    handleCallback()
  }, [handleRedirectCallback, router, searchParams])

  return (
    <div className="flex min-h-screen items-center justify-center bg-background">
      <div className="text-center space-y-4">
        <Loader2 className="h-8 w-8 animate-spin mx-auto text-primary" />
        <p className="text-muted-foreground">{t('sso_completing_login')}</p>
      </div>
    </div>
  )
}
