"use client"

import { SignedIn, SignedOut, SignInButton } from "@clerk/nextjs"
import { Button } from "@playkit/ui/button"
import { UserNav } from "@/components/user-nav"
import { ErrorBoundary } from "@playkit/ui/error-boundary"
import Image from "next/image"
import { motion } from "framer-motion"
import { BookOpenIcon } from "lucide-react"
import Link from "next/link"
import { useTranslations } from "next-intl"
import { dashboardUrl } from "@/lib/dashboard-url"

// Signed-in users go straight to the dashboard console (separate origin).
function DashboardButton() {
  const t = useTranslations("homepage.header")

  return (
    <Link href={dashboardUrl()}>
      <ErrorBoundary name="DashboardAccessButton">
        <motion.div
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.95 }}
        >
          <Button size="sm" className="font-pixel bg-cyan-600 hover:bg-cyan-500 text-black border-b-2 border-cyan-800 active:border-b-0 active:translate-y-1 transition-all rounded-none">
            {t("console")}
          </Button>
        </motion.div>
      </ErrorBoundary>
    </Link>
  )
}

export function HomepageHeader() {
  const t = useTranslations("homepage.header")

  return (
    <header className="fixed top-0 left-0 right-0 z-50 border-b border-gray-800 bg-black/80 backdrop-blur-md text-gray-100">
      <div className="container mx-auto px-4 py-3 flex justify-between items-center">
        <div className="flex items-center">
          {/* 所有设备显示完整logo */}
          <Image
            src="/logo-full-dark.png"
            alt="PlayKit.ai"
            width={200}
            height={23}
            className="h-6 md:h-8 w-auto invert brightness-200 opacity-90"
          />
        </div>
        <div className="flex items-center space-x-4">
          {/* 文档链接 */}
          <Link href="https://docs.playkit.ai" target="_blank" rel="noopener noreferrer">
            <motion.div
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              className="hidden md:block"
            >
              <Button size="sm" className="flex items-center gap-2 font-pixel bg-gray-700 hover:bg-gray-600 text-gray-100 border-b-2 border-gray-800 active:border-b-0 active:translate-y-1 transition-all rounded-none">
                <BookOpenIcon className="h-4 w-4" />
                {t("docs")}
              </Button>
            </motion.div>
          </Link>
          <SignedOut>
            <SignInButton>
              <Button size="sm" className="font-pixel bg-gray-800 text-white hover:bg-gray-700 border border-gray-600 rounded-none">{t("login")}</Button>
            </SignInButton>
          </SignedOut>
          <SignedIn>
            <DashboardButton />
            <div className="ml-2 pl-2 border-l border-gray-700">
               <ErrorBoundary name="UserNav-Header">
                 <UserNav />
               </ErrorBoundary>
            </div>
          </SignedIn>
        </div>
      </div>
    </header>
  )
}