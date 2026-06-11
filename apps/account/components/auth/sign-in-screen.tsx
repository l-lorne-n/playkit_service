"use client"

import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { useTranslations } from "@/components/oauth/i18n"
import type { Audience } from "./audience"
import type { GameBrand } from "./game-brand"
import { AuthShell } from "./auth-shell"
import { SignInForm } from "./sign-in-form"

export function SignInScreen({ audience, artSrc, game }: { audience: Audience; artSrc: string; game?: GameBrand | null }) {
  const { t } = useTranslations()
  const searchParams = useSearchParams()
  const qs = searchParams.toString()
  const signUpHref = qs ? `/sign-up?${qs}` : "/sign-up"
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
    : t("auth_signin_subtitle")

  return (
    <AuthShell
      artSrc={game?.promoImageUrl || artSrc}
      heroTitle={hero.title}
      heroDesc={hero.desc}
      title={t("auth_signin_title")}
      subtitle={subtitle}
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
