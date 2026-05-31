"use client"

import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { useTranslations } from "@/components/oauth/i18n"
import { AuthShell } from "./auth-shell"
import { SignInForm } from "./sign-in-form"

export function SignInScreen() {
  const { t } = useTranslations()
  const searchParams = useSearchParams()
  const qs = searchParams.toString()
  const signUpHref = qs ? `/sign-up?${qs}` : "/sign-up"

  return (
    <AuthShell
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
