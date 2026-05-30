import type React from "react"
import type { Metadata } from "next"
import { Inter } from "next/font/google"
import { cookies, headers } from "next/headers"
import "./globals.css"
import { ClerkProvider } from "@clerk/nextjs"
import { zhCN, zhTW, enGB } from "@clerk/localizations"

export const dynamic = "force-dynamic"

const inter = Inter({ subsets: ["latin"] })

export const metadata: Metadata = {
  title: "PlayKit Account",
  description: "PlayKit Account & OAuth Service",
}

// 根据语言代码选择 Clerk 本地化（与 apps/dashboard 一致；本仓库沿用每 app 各自一份的模式）
function getClerkLocalization(locale: string) {
  if (locale === "zh-TW") {
    const localization = structuredClone(zhTW)
    if (localization.signUp?.start) {
      localization.signUp.start.actionLink__use_email = "使用郵箱註冊"
      localization.signUp.start.actionLink__use_phone = "使用手機註冊"
    }
    localization.formFieldInputPlaceholder__firstName = "姓"
    localization.formFieldInputPlaceholder__lastName = "名"
    localization.formFieldInputPlaceholder__emailAddress = "輸入郵箱"
    localization.formFieldInputPlaceholder__phoneNumber = "輸入手機號"
    return localization
  }
  if (locale === "zh-CN" || locale.startsWith("zh")) {
    const localization = structuredClone(zhCN)
    if (localization.signUp?.start) {
      localization.signUp.start.actionLink__use_email = "使用邮箱注册"
      localization.signUp.start.actionLink__use_phone = "使用手机注册"
    }
    localization.formFieldInputPlaceholder__firstName = "姓"
    localization.formFieldInputPlaceholder__lastName = "名"
    localization.formFieldInputPlaceholder__emailAddress = "输入邮箱"
    localization.formFieldInputPlaceholder__phoneNumber = "输入手机号"
    return localization
  }
  return enGB
}

// 探测 locale：先读 cookie `locale`（与 dashboard 的语言切换同名），否则按 Accept-Language。
// 故意不引入 next-intl —— account 只需给 Clerk 组件一个 locale，没有页面文案要翻。
async function detectLocale(): Promise<string> {
  const cookieStore = await cookies()
  const fromCookie = cookieStore.get("locale")?.value
  if (fromCookie === "en" || fromCookie === "zh-CN" || fromCookie === "zh-TW") {
    return fromCookie
  }
  const headersList = await headers()
  const acceptLanguage = (headersList.get("accept-language") || "").toLowerCase()
  if (acceptLanguage.startsWith("zh")) {
    if (
      acceptLanguage.includes("tw") ||
      acceptLanguage.includes("hk") ||
      acceptLanguage.includes("hant")
    ) {
      return "zh-TW"
    }
    return "zh-CN"
  }
  return "en"
}

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const locale = await detectLocale()

  return (
    <ClerkProvider
      publishableKey={process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY}
      signInFallbackRedirectUrl="/"
      signUpFallbackRedirectUrl="/"
      signInUrl="/sign-in"
      signUpUrl="/sign-up"
      localization={getClerkLocalization(locale)}
      // 允许登录后带 ?redirect_url= 跨子域回跳到各消费方 app。同根域 session 已共享，
      // 这里只是把回跳目标列入白名单（防子域 cookie 泄漏校验）。按实际域名增减。
      allowedRedirectOrigins={[
        "https://dashboard.playkit.ai",
        "https://playkit.ai",
        "https://admin.playkit.ai",
        "https://player.playkit.ai",
      ]}
    >
      <html lang={locale}>
        <body className={inter.className}>{children}</body>
      </html>
    </ClerkProvider>
  )
}
