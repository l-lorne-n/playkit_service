import type React from "react";
import type { Metadata } from "next";
import { Inter } from "next/font/google";
import Script from "next/script";
import "./globals.css";
import "@/styles/mobile.css";
import { ClerkProvider } from "@clerk/nextjs";
import { Toaster } from "@playkit/ui";
import { zhCN, zhTW, enGB } from "@clerk/localizations";
import { NextIntlClientProvider } from "next-intl";
import { getMessages, getLocale } from "next-intl/server";
import { BrowserCheckProvider } from "@/components/browser-check-provider";
import { isCN } from "@/lib/region-utils";

const inter = Inter({ subsets: ["latin"] });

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
    // 繁体中文自定义
    if (zhTW.signUp?.start) {
      zhTW.signUp.start.actionLink__use_email = "使用郵箱註冊"
      zhTW.signUp.start.actionLink__use_phone = "使用手機註冊"
    }
    zhTW.formFieldInputPlaceholder__firstName = "姓"
    zhTW.formFieldInputPlaceholder__lastName = "名"
    zhTW.formFieldInputPlaceholder__emailAddress = "輸入郵箱"
    zhTW.formFieldInputPlaceholder__phoneNumber = "輸入手機號"
    return zhTW;
  }
  if (locale === "zh-CN" || locale.startsWith("zh")) {
    // 简体中文自定义
    if (zhCN.signUp?.start) {
      zhCN.signUp.start.actionLink__use_email = "使用邮箱注册"
      zhCN.signUp.start.actionLink__use_phone = "使用手机注册"
    }
    zhCN.formFieldInputPlaceholder__firstName = "姓"
    zhCN.formFieldInputPlaceholder__lastName = "名"
    zhCN.formFieldInputPlaceholder__emailAddress = "输入邮箱"
    zhCN.formFieldInputPlaceholder__phoneNumber = "输入手机号"
    return zhCN;
  }
  // if (locale.startsWith("ja")) return jaJP;
  return enGB;
}

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // 从 next-intl 获取当前语言和翻译消息
  const locale = await getLocale();
  const messages = await getMessages();
  const clerkLocalization = getClerkLocalization(locale);

  return (
    <ClerkProvider
      publishableKey={process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY}
      signInFallbackRedirectUrl="/dashboard"
      signUpFallbackRedirectUrl="/"
      signInUrl="/sign-in"
      signUpUrl="/sign-up"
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
        <body className={inter.className}>
          <NextIntlClientProvider messages={messages}>
            <BrowserCheckProvider>
              {children}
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
