"use client"

import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { useTranslations } from "@/components/oauth/i18n"
import type { Audience } from "./audience"
import type { GameBrand } from "./game-brand"
import { AuthShell } from "./auth-shell"
import { SignUpForm } from "./sign-up-form"

export function SignUpScreen({ audience, artSrc, game }: { audience: Audience; artSrc: string; game?: GameBrand | null }) {
  const { t } = useTranslations()
  const searchParams = useSearchParams()
  const qs = searchParams.toString()
  const signInHref = qs ? `/sign-in?${qs}` : "/sign-in"
  const hero = audience === "developer"
    ? { title: t("auth_hero_dev_title"), desc: t("auth_hero_dev_desc") }
    : { title: t("auth_hero_player_title"), desc: t("auth_hero_player_desc") }
  const subtitle = game
    ? (
      <span className="inline-flex items-center gap-1.5">
        {game.iconUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={game.iconUrl} alt="" className="h-5 w-5 rounded object-cover" />
        ) : null}
        <span><span className="font-medium text-foreground">{game.name}</span> {t("login_uses_playkit")}</span>
      </span>
    )
    : t("auth_signup_subtitle")

  return (
    <AuthShell
      artSrc={game?.promoImageUrl || artSrc}
      heroTitle={hero.title}
      heroDesc={hero.desc}
      title={t("auth_signup_title")}
      subtitle={subtitle}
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
