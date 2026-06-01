"use client"

import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { useTranslations } from "@/components/oauth/i18n"
import type { Audience } from "./audience"
import { AuthShell } from "./auth-shell"
import { SignInForm } from "./sign-in-form"

export function SignInScreen({ audience, artSrc }: { audience: Audience; artSrc: string }) {
  const { t } = useTranslations()
  const searchParams = useSearchParams()
  const qs = searchParams.toString()
  const signUpHref = qs ? `/sign-up?${qs}` : "/sign-up"
  const hero = audience === "developer"
    ? { title: t("auth_hero_dev_title"), desc: t("auth_hero_dev_desc") }
    : { title: t("auth_hero_player_title"), desc: t("auth_hero_player_desc") }

  return (
    <AuthShell
      artSrc={artSrc}
      heroTitle={hero.title}
      heroDesc={hero.desc}
      title={t("auth_signin_title")}
      subtitle={t("auth_signin_subtitle")}
      footer={
        <>
          {t("auth_no_account")}{" "}
          <Link href={signUpHref} className="font-medium text-primary hover:underline">
            {t("auth_signup_link")}
          </Link>
        </>
      }
    >
      <SignInForm />
    </AuthShell>
  )
}
