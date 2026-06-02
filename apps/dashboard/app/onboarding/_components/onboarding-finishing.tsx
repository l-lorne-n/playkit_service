"use client"

import { useEffect, useState } from "react"
import { useAuth, useUser } from "@clerk/nextjs"
import { useTranslations } from "next-intl"
import { Button, Card, CardContent } from "@playkit/ui"

/**
 * Shown when the survey is already complete but the active session still reads
 * `role: player` — i.e. the promotion landed in Clerk's backend but the SSR
 * `__session` cookie hasn't caught up yet. Bounded retry: reload the user +
 * force a fresh session token, then hard-reload so SSR re-reads fresh claims.
 * This turns a possible redirect bounce (dashboard → onboarding → dashboard)
 * into a self-healing, recoverable state with a manual escape hatch.
 */
export function OnboardingFinishing() {
  const t = useTranslations("dashboard.onboarding")
  const { user } = useUser()
  const { getToken } = useAuth()
  const [stuck, setStuck] = useState(false)

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      for (let i = 0; i < 5 && !cancelled; i++) {
        await user?.reload().catch(() => {})
        const role = user?.publicMetadata?.role
        if (role && role !== "player") {
          await getToken({ skipCache: true }).catch(() => null)
          if (!cancelled) window.location.assign("/")
          return
        }
        await new Promise((r) => setTimeout(r, 800))
      }
      if (!cancelled) setStuck(true)
    })()
    return () => {
      cancelled = true
    }
  }, [user, getToken])

  return (
    <div className="flex min-h-svh items-center justify-center px-4">
      <Card className="w-full max-w-sm">
        <CardContent className="flex flex-col items-center gap-4 py-10 text-center">
          <span
            className="h-6 w-6 animate-spin rounded-full border-2 border-muted-foreground/30 border-t-foreground"
            aria-hidden
          />
          <p className="text-sm text-muted-foreground">{t("finishing")}</p>
          {stuck ? (
            <Button onClick={() => window.location.assign("/")}>
              {t("continue")}
            </Button>
          ) : null}
        </CardContent>
      </Card>
    </div>
  )
}
