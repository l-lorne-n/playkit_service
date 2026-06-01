"use client"

import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { useTranslations } from "@/components/oauth/i18n"
import type { Audience } from "./audience"
import { AuthShell } from "./auth-shell"
import { SignUpForm } from "./sign-up-form"

export function SignUpScreen({ audience, artSrc }: { audience: Audience; artSrc: string }) {
  const { t } = useTranslations()
  const searchParams = useSearchParams()
  const qs = searchParams.toString()
  const signInHref = qs ? `/sign-in?${qs}` : "/sign-in"
  const hero = audience === "developer"
    ? { title: t("auth_hero_dev_title"), desc: t("auth_hero_dev_desc") }
    : { title: t("auth_hero_player_title"), desc: t("auth_hero_player_desc") }

  return (
    <AuthShell
      artSrc={artSrc}
      heroTitle={hero.title}
      heroDesc={hero.desc}
      title={t("auth_signup_title")}
      subtitle={t("auth_signup_subtitle")}
      footer={
        <>
          {t("auth_have_account")}{" "}
          <Link href={signInHref} className="font-medium text-primary hover:underline">
            {t("auth_signin_link")}
          </Link>
        </>
      }
    >
      <SignUpForm />
    </AuthShell>
  )
}
