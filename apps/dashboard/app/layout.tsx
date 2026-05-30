import type React from "react";
import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import Script from "next/script";
import "./globals.css";
import "@/styles/mobile.css";
import { ClerkProvider } from "@clerk/nextjs";
import { Toaster } from "@playkit/ui";
import { zhCN, zhTW, enGB } from "@clerk/localizations";
import { NextIntlClientProvider } from "next-intl";
import { getMessages, getLocale, getTranslations } from "next-intl/server";
import { BrowserCheckProvider } from "@/components/browser-check-provider";
import { isCN } from "@/lib/region-utils";

const inter = Inter({ subsets: ["latin"] });

// Next.js does NOT inject a viewport meta tag automatically. Without
// `width=device-width, initial-scale=1`, mobile browsers (including
// DevTools' device emulation) fall back to a virtual ~980px viewport and
// shrink the page down to fit — that's the "整体缩放" the user reported.
// initialScale=1 + width=device-width is the standard contract for
// responsive pages. We deliberately do NOT set maximumScale / userScalable
// so users with low vision can still pinch-zoom (a11y).
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

export const metadata: Metadata = {
  title: "PlayKit.ai: AI Infra for Games",
  description: "The AI infrastructure platform for game developers. Easy SDKs, curated models, zero upfront costs.",
  metadataBase: new URL("https://playkit.ai"),
  keywords: ["AI", "game development", "SDK", "Unity", "Unreal", "Godot", "AI infrastructure", "game developers"],
  authors: [{ name: "PlayKit.ai" }],
  openGraph: {
    title: "PlayKit.ai: AI Infra for Games",
    description: "The AI infrastructure platform for game developers. Easy SDKs, curated models, zero upfront costs.",
    url: "https://playkit.ai",
    siteName: "PlayKit.ai",
    images: [
      {
        url: "https://playkit.ai/og.png",
        width: 1200,
        height: 630,
        alt: "PlayKit.ai - AI Infrastructure for Game Developers",
      },
    ],
    locale: "en_US",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "PlayKit.ai: AI Infra for Games",
    description: "The AI infrastructure platform for game developers. Easy SDKs, curated models, zero upfront costs.",
    images: ["https://playkit.ai/og.png"],
  },
  icons: {
    icon: "/favicon.ico",
  },
  other: {
    "linkedin:title": "PlayKit.ai: AI Infra for Games",
    "linkedin:description": "The AI infrastructure platform for game developers. Easy SDKs, curated models, zero upfront costs.",
  },
};

// 根据语言代码选择 Clerk 本地化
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

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // 从 next-intl 获取当前语言和翻译消息
  const locale = await getLocale();
  const messages = await getMessages();
  const tc = await getTranslations("common");
  const clerkLocalization = getClerkLocalization(locale);

  return (
    <ClerkProvider
      publishableKey={process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY}
      signInFallbackRedirectUrl="/"
      signUpFallbackRedirectUrl="/"
      // signInUrl/signUpUrl come from NEXT_PUBLIC_CLERK_SIGN_IN_URL /
      // NEXT_PUBLIC_CLERK_SIGN_UP_URL (→ central authenticator). Set them via
      // env, not props, so the middleware (which can't read provider props) and
      // client components agree. localization still applies to in-app Clerk UI
      // (e.g. UserButton).
      localization={clerkLocalization}
    >
      <html lang={locale} suppressHydrationWarning>
        <head>
          <Script
            defer
            src="https://cloud.umami.is/script.js"
            data-website-id="0d7fe905-e5ef-480a-836d-6e01ee258026"
            strategy="afterInteractive"
          />
        </head>
        <body className={inter.className}>
          <a
            href="#main-content"
            className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-background focus:px-4 focus:py-2 focus:text-foreground focus:shadow-md"
          >
            {tc("skipToContent")}
          </a>
          <NextIntlClientProvider messages={messages}>
            <BrowserCheckProvider>
              <main id="main-content">{children}</main>
            </BrowserCheckProvider>
            <Toaster />
          </NextIntlClientProvider>
          {isCN() && (
            <footer className="w-full py-2 text-center text-xs text-muted-foreground border-t">
              <a href="https://beian.miit.gov.cn/" target="_blank" rel="noopener noreferrer" className="hover:underline">
                此处显示备案号
              </a>
            </footer>
          )}
        </body>
      </html>
    </ClerkProvider>
  );
}
