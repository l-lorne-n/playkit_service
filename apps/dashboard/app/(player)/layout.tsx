import type React from "react"
import Image from "next/image"
import Link from "next/link"
import { UserNav } from "@/components/user-nav"

/**
 * Minimal shell for Player-facing pages.
 *
 * No sidebar, no app chrome — just a branded header, centered content,
 * and a minimal footer.  Used by `/welcome` and any future player-only
 * landing pages.
 */
export default function PlayerLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <div className="flex min-h-screen flex-col bg-background">
      {/* ── Header ── */}
      <header className="sticky top-0 z-30 border-b bg-card/80 backdrop-blur-sm">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3 sm:px-6">
          <Link href="/welcome" className="flex items-center">
            <Image
              src="/logo-full-dark.png"
              alt="PlayKit.ai"
              width={200}
              height={23}
              className="hidden h-7 w-auto dark:hidden md:block"
            />
            <Image
              src="/logo-full-light.png"
              alt="PlayKit.ai"
              width={200}
              height={23}
              className="hidden h-7 w-auto md:dark:block"
            />
            <Image
              src="/logo-icon.png"
              alt="PlayKit.ai"
              width={32}
              height={32}
              className="h-8 w-8 md:hidden"
            />
          </Link>
          <UserNav />
        </div>
      </header>

      {/* ── Content ── */}
      <main className="flex-1">
        <div className="mx-auto max-w-2xl px-4 py-8 sm:px-6">
          {children}
        </div>
      </main>

      {/* ── Footer ── */}
      <footer className="border-t py-6">
        <p className="text-center text-xs text-muted-foreground">
          &copy; 2026 PlayKit.ai
        </p>
      </footer>
    </div>
  )
}
