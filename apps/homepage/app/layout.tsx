import type React from "react"
import type { Metadata } from "next"
// Temporarily disable Google Fonts to avoid build failures when network is unavailable
// import { Inter } from "next/font/google"
import Script from "next/script"
import "./globals.css"
import { ClerkProvider } from "@clerk/nextjs"
import { zhCN, zhTW, enGB } from "@clerk/localizations"
import { NextIntlClientProvider } from "next-intl"
import { getMessages, getLocale } from "next-intl/server"
import { BrowserCheckProvider } from "@/components/browser-check-provider"

// Use system fonts when Google Fonts is unavailable
// const inter = Inter({
//   subsets: ["latin"],
//   display: "swap",
//   fallback: ["system-ui", "arial"]
// })

export const metadata: Metadata = {
  title: "PlayKit.ai",
  description: "AI Native Gaming Platform - Build the future of gaming with AI",
}

// Select Clerk localization based on locale code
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

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const locale = await getLocale()
  const messages = await getMessages()
  const clerkLocalization = getClerkLocalization(locale)

  return (
    <ClerkProvider
      publishableKey={process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY}
      localization={clerkLocalization}
    >
      <html lang={locale}>
        <head>
          <Script
            defer
            src="https://cloud.umami.is/script.js"
            data-website-id="0d7fe905-e5ef-480a-836d-6e01ee258026"
            strategy="afterInteractive"
          />
        </head>
        <body className="font-sans">
          <NextIntlClientProvider messages={messages}>
            <BrowserCheckProvider>
              {children}
            </BrowserCheckProvider>
          </NextIntlClientProvider>
        </body>
      </html>
    </ClerkProvider>
  )
}
