import type React from "react"
import type { Metadata } from "next"
import { Inter } from "next/font/google"
import "./globals.css"
import { ClerkProvider } from "@clerk/nextjs"
import { Toaster } from "@playkit/ui"
import { zhCN, zhTW, enGB } from "@clerk/localizations"

export const dynamic = "force-dynamic"

const inter = Inter({ subsets: ["latin"] })

export const metadata: Metadata = {
  title: "PlayKit Player Portal",
  description: "Manage your credits and gameplay",
}

// Select Clerk localization based on locale
function getClerkLocalization(locale: string) {
  if (locale === "zh-TW") {
    if (zhTW.signUp?.start) {
      zhTW.signUp.start.actionLink__use_email = "使用郵箱註冊"
      zhTW.signUp.start.actionLink__use_phone = "使用手機註冊"
    }
    zhTW.formFieldInputPlaceholder__firstName = "姓"
    zhTW.formFieldInputPlaceholder__lastName = "名"
    zhTW.formFieldInputPlaceholder__emailAddress = "輸入郵箱"
    zhTW.formFieldInputPlaceholder__phoneNumber = "輸入手機號"
    return zhTW
  }
  if (locale === "zh-CN" || locale.startsWith("zh")) {
    if (zhCN.signUp?.start) {
      zhCN.signUp.start.actionLink__use_email = "使用邮箱注册"
      zhCN.signUp.start.actionLink__use_phone = "使用手机注册"
    }
    zhCN.formFieldInputPlaceholder__firstName = "姓"
    zhCN.formFieldInputPlaceholder__lastName = "名"
    zhCN.formFieldInputPlaceholder__emailAddress = "输入邮箱"
    zhCN.formFieldInputPlaceholder__phoneNumber = "输入手机号"
    return zhCN
  }
  return enGB
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const locale = "zh-CN" // Default to Chinese, can be enhanced with locale detection
  const clerkLocalization = getClerkLocalization(locale)

  return (
    <ClerkProvider
      publishableKey={process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY}
      signInFallbackRedirectUrl="/"
      signUpFallbackRedirectUrl="/"
      // signInUrl/signUpUrl come from NEXT_PUBLIC_CLERK_SIGN_IN_URL /
      // NEXT_PUBLIC_CLERK_SIGN_UP_URL (→ central authenticator, apps/account), so
      // both middleware and client redirects funnel login/registration there.
      localization={clerkLocalization}
    >
      <html lang={locale}>
        <body className={inter.className}>
          {children}
          <Toaster />
        </body>
      </html>
    </ClerkProvider>
  )
}
