"use client"

import * as React from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { useTranslations } from "next-intl"
import { SidebarTrigger } from "@playkit/ui"
import { CommandPaletteTrigger } from "./command-palette"
import {
  TitleChannelSwitcher,
  type TitleOption,
} from "./title-channel-switcher"

/**
 * Map the *last* URL segment to a human-readable i18n key.
 * Used to display the current page label after the Title/Channel switcher.
 */
const PAGE_LABEL_KEY: Record<string, string> = {
  ai: "sidebar.aiStudio",
  configure: "sidebar.group.configure",
  auth: "sidebar.configure.auth",
  safety: "sidebar.configure.safety",
  notifications: "sidebar.configure.notifications",
  monetize: "sidebar.group.monetize",
  mode: "sidebar.monetize.mode",
  iap: "sidebar.monetize.iap",
  currency: "sidebar.monetize.currency",
  gifts: "sidebar.monetize.gifts",
  observe: "sidebar.group.observe",
  logs: "sidebar.observe.logs",
  activity: "sidebar.observe.activity",
  spend: "sidebar.observe.spend",
  sdk: "sidebar.sdk",
  support: "sidebar.support",
  wallet: "sidebar.account.wallet",
  org: "sidebar.account.org",
  settings: "sidebar.account.settings",
}

/** Thin `/` separator styled to be very subtle (Vercel-style). */
function Slash() {
  return (
    <span
      className="select-none px-1.5 text-lg font-thin text-muted-foreground/30"
      aria-hidden
    >
      /
    </span>
  )
}

interface Props {
  titles: TitleOption[]
}

export function StudioHeader({ titles }: Props) {
  const t = useTranslations("studio")
  const pathname = usePathname() ?? "/"
  const segments = pathname.split("/").filter(Boolean)

  // Derive current page label from the last URL segment.
  const lastSegment = segments[segments.length - 1]
  const pageKey = lastSegment ? PAGE_LABEL_KEY[lastSegment] : undefined
  const pageLabel = pageKey ? t(pageKey) : undefined

  return (
    <header className="sticky top-0 z-10 flex h-12 shrink-0 items-center border-b bg-background/95 px-2 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div className="flex min-w-0 flex-1 items-center">
        {/* Sidebar toggle */}
        <SidebarTrigger className="shrink-0" />

        <Slash />

        {/* Brand — always visible, links to studio home */}
        <Link
          href="/ai"
          className="shrink-0 text-sm font-semibold text-foreground transition-colors hover:text-foreground/80"
        >
          PlayKit
        </Link>

        <Slash />

        {/* Title / Channel switcher (Vercel-style inline selector) */}
        <TitleChannelSwitcher titles={titles} />

        {/* Current page label — only shown when there's a recognisable page */}
        {pageLabel ? (
          <>
            <Slash />
            <span className="truncate text-[13px] text-muted-foreground">
              {pageLabel}
            </span>
          </>
        ) : null}
      </div>

      {/* Right side: command palette trigger */}
      <div className="shrink-0 pl-2">
        <CommandPaletteTrigger />
      </div>
    </header>
  )
}
