"use client"

import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { useTranslations } from "@/components/oauth/i18n"
import { AuthShell } from "./auth-shell"
import { SignUpForm } from "./sign-up-form"

export function SignUpScreen() {
  const { t } = useTranslations()
  const searchParams = useSearchParams()
  const qs = searchParams.toString()
  const signInHref = qs ? `/sign-in?${qs}` : "/sign-in"

  return (
    <AuthShell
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
