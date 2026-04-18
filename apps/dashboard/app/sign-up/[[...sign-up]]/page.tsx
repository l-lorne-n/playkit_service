import { SignUp } from "@clerk/nextjs"
import Image from "next/image"
import Link from "next/link"
import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("common.auth")
  return {
    title: t("signUpMeta.title"),
    description: t("signUpMeta.description"),
  }
}

export default async function SignUpPage() {
  const t = await getTranslations("common.auth")

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-purple-50/50 to-white">
      {/* Animated background elements */}
      <div className="fixed inset-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-40 -right-40 w-80 h-80 bg-purple-100/30 rounded-full blur-3xl animate-pulse motion-reduce:animate-none" />
        <div className="absolute -bottom-40 -left-40 w-80 h-80 bg-blue-100/30 rounded-full blur-3xl animate-pulse delay-700 motion-reduce:animate-none" />
        <div className="absolute top-1/3 left-1/3 transform -translate-x-1/2 -translate-y-1/2 w-96 h-96 bg-gradient-to-r from-purple-100/20 to-blue-100/20 rounded-full blur-3xl animate-pulse delay-500 motion-reduce:animate-none" />
      </div>

      <header className="relative border-b bg-white/60 backdrop-blur-md border-white/20">
        <div className="container mx-auto px-4 py-4 flex justify-between items-center">
          <Link href="/" className="flex items-center transition-transform hover:scale-105 duration-300">
            <Image
              src="/logo-full-dark.png"
              alt="PlayKit.ai"
              width={200}
              height={23}
              className="hidden md:block h-8 w-auto"
            />
            <Image
              src="/logo-icon.png"
              alt="PlayKit.ai"
              width={32}
              height={32}
              className="md:hidden h-8 w-8"
            />
          </Link>
        </div>
      </header>

      <div className="relative flex items-center justify-center min-h-[calc(100vh-80px)] p-4">
        <div className="max-w-md w-full">
          <div className="text-center mb-8 space-y-3">
            <h1 className="text-3xl font-bold bg-gradient-to-r from-gray-900 via-gray-800 to-gray-900 bg-clip-text text-transparent">
              {t("createAccount")}
            </h1>
            <p className="text-gray-600 leading-relaxed">{t("signUpSubtitle")}</p>
            <div className="flex justify-center">
              <div className="w-16 h-px bg-gradient-to-r from-transparent via-purple-500 to-transparent"></div>
            </div>
          </div>

          <div className="relative group">
            <div className="absolute -inset-1 bg-gradient-to-r from-purple-500/20 to-blue-500/20 rounded-lg blur-lg group-hover:blur-xl transition-all duration-300 opacity-75"></div>
            <div className="relative">
              <SignUp
                appearance={{
                  elements: {
                    rootBox: "mx-auto",
                    card: "shadow-2xl bg-white/80 backdrop-blur-md border border-white/30 rounded-lg",
                    headerTitle: "hidden",
                    headerSubtitle: "hidden",
                    socialButtonsBlockButton: "bg-white/70 hover:bg-white/90 border border-gray-200/50 backdrop-blur-sm transition-all duration-300 hover:scale-[1.02] hover:shadow-md",
                    formButtonPrimary: "bg-gradient-to-r from-purple-600 to-purple-700 hover:from-purple-700 hover:to-purple-800 transition-all duration-300 hover:scale-[1.02] shadow-lg hover:shadow-xl",
                    footerActionLink: "text-purple-600 hover:text-purple-700 transition-colors duration-200",
                    formFieldInput: "border-gray-200/50 bg-white/50 backdrop-blur-sm focus:border-purple-500 focus:ring-purple-500/20 transition-all duration-300",
                    identityPreviewText: "text-gray-700",
                    identityPreviewEditButton: "text-purple-600 hover:text-purple-700"
                  },
                }}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
