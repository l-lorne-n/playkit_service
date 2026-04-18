import type React from "react"
import Image from "next/image"
import Link from "next/link"
import { UserNav } from "@/components/user-nav"

/**
 * Minimal shell for Player-facing pages.
 *
 * No sidebar, no app chrome — just a branded header and the page content.
 * Used by `/welcome` and any future player-only landing pages.
 */
export default function PlayerLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <div className="min-h-screen bg-background">
      <header className="border-b bg-card/80 backdrop-blur-sm">
        <div className="container mx-auto flex items-center justify-between px-4 py-4">
          <Link href="/" className="flex items-center">
            <Image
              src="/logo-full-dark.png"
              alt="PlayKit.ai"
              width={200}
              height={23}
              className="hidden h-8 w-auto md:block"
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

      <main className="container mx-auto px-4 py-10">{children}</main>
    </div>
  )
}
