"use client"

import { SignedIn, SignedOut, SignInButton } from "@clerk/nextjs"
import { Button } from "@playkit/ui/button"
import { UserNav } from "@/components/user-nav"
import { ErrorBoundary } from "@playkit/ui/error-boundary"
import Image from "next/image"
import { useEffect, useState } from "react"
import { useUser } from "@clerk/nextjs"
import { motion } from "framer-motion"
import { SparklesIcon, BookOpenIcon } from "lucide-react"
import Link from "next/link"
import { useTranslations } from "next-intl"

// DashboardButton component from homepage
function DashboardButton() {
  const { user } = useUser()
  const [canAccess, setCanAccess] = useState(false)
  const [loading, setLoading] = useState(true)
  const t = useTranslations("homepage.header")

  useEffect(() => {
    if (user) {
      const role = user.publicMetadata?.role as string | undefined
      setCanAccess(!!role)
    }
    setLoading(false)
  }, [user])

  if (loading) {
    return (
      <Button size="sm" className="font-pixel bg-cyan-950/30 text-cyan-400 border border-cyan-900/50 animate-pulse rounded-none">
        {t("loading")}
      </Button>
    )
  }

  if (canAccess) {
    return (
      <Link href="/dashboard">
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
  } else {
    return (
      <Link href="/apply-developer">
        <ErrorBoundary name="ApplyDeveloperButton">
          <motion.div
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
          >
            <Button size="sm" className="font-pixel bg-purple-600 hover:bg-purple-500 text-white border-b-2 border-purple-800 active:border-b-0 active:translate-y-1 transition-all rounded-none">
              {t("registerDeveloper")}
              <SparklesIcon className="ml-2 h-3 w-3" />
            </Button>
          </motion.div>
        </ErrorBoundary>
      </Link>
    )
  }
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