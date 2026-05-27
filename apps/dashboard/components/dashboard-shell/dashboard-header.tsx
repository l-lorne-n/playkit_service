"use client"

import * as React from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { useTranslations } from "next-intl"
import { OrganizationSwitcher } from "@clerk/nextjs"
import { SidebarTrigger } from "@playkit/ui"
import { CommandPaletteTrigger } from "./command-palette"
import { LanguageSwitcher } from "@/components/language-switcher"
import { UserNav } from "@/components/user-nav"
import {
  TitleChannelSwitcher,
  type TitleOption,
} from "./title-channel-switcher"
import { HeaderRoleBadge } from "./role-badge"

/**
 * Map the *last* URL segment to a human-readable i18n key.
 * Used to display the current page label after the Title/Channel switcher.
 */
const PAGE_LABEL_KEY: Record<string, string> = {
  models: "sidebar.group.models",
  text: "sidebar.models.text",
  image: "sidebar.models.image",
  voice: "sidebar.models.voice",
  "3d": "sidebar.models.threeD",
  configure: "sidebar.group.configure",
  auth: "sidebar.configure.auth",
  safety: "sidebar.configure.safety",
  notifications: "sidebar.configure.notifications",
  monetize: "sidebar.group.monetize",
  mode: "sidebar.monetize.mode",
  iap: "sidebar.monetize.iap",
  currency: "sidebar.monetize.currency",
  incentives: "sidebar.monetize.incentives",
  observe: "sidebar.group.observe",
  logs: "sidebar.observe.logs",
  activity: "sidebar.observe.activity",
  spend: "sidebar.observe.spend",
  dev: "sidebar.group.microbackend",
  workflows: "sidebar.dev.workflows",
  storage: "sidebar.dev.storage",
  usage: "sidebar.dev.usage",
  sdk: "sidebar.sdk",
  tokens: "sidebar.tokens",
  wallet: "sidebar.account.wallet",
  org: "sidebar.account.org",
  settings: "sidebar.account.settings",
}

/** Default href for group-level sections (first item in each group). */
const SECTION_DEFAULT_HREF: Record<string, string> = {
  models: "/models/text",
  configure: "/configure/auth",
  monetize: "/monetize/mode",
  observe: "/observe/activity",
  dev: "/dev/workflows",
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
  orgRole: string | null
  viewMode: "my" | "all"
}

export function DashboardHeader({ titles, orgRole, viewMode }: Props) {
  const t = useTranslations("dashboard.shell")
  const pathname = usePathname() ?? "/"
  const segments = pathname.split("/").filter(Boolean)

  const breadcrumbs = segments
    .map((seg) => {
      const key = PAGE_LABEL_KEY[seg]
      return key ? { segment: seg, label: t(key) } : null
    })
    .filter((b): b is { segment: string; label: string } => b !== null)

  return (
    <header className="sticky top-0 z-10 flex h-12 shrink-0 items-center border-b bg-background/95 px-2 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div className="flex min-w-0 flex-1 items-center">
        {/* Sidebar toggle — desktop only. On mobile, shadcn's Sidebar would
            otherwise auto-render as a Sheet drawer when this trigger fires,
            which competes with the bottom pill-bar drill-down nav. Mobile
            users open nav via the pill-bar's menu button instead. */}
        <SidebarTrigger className="hidden shrink-0 md:flex" />

        <Slash />

        {/* Brand — always visible, links to dashboard home */}
        <Link
          href="/"
          className="shrink-0 text-sm font-semibold text-foreground transition-colors hover:text-foreground/80"
        >
          PlayKit
        </Link>

        <Slash />

        {/* Title / Channel switcher (Vercel-style inline selector) */}
        <TitleChannelSwitcher
          titles={titles}
          orgRole={orgRole}
          viewMode={viewMode}
        />
        <HeaderRoleBadge />

        {/* Breadcrumb labels for recognised URL segments */}
        {breadcrumbs.map((crumb, i) => (
          <React.Fragment key={crumb.segment}>
            <Slash />
            {i < breadcrumbs.length - 1 ? (
              <Link
                href={SECTION_DEFAULT_HREF[crumb.segment] ?? `/${crumb.segment}`}
                className="text-[13px] text-muted-foreground transition-colors hover:text-foreground/80"
              >
                {crumb.label}
              </Link>
            ) : (
              <span className="truncate text-[13px] text-muted-foreground">
                {crumb.label}
              </span>
            )}
          </React.Fragment>
        ))}
      </div>

      {/* Right side: command palette + org switcher + lang + user */}
      <div className="flex shrink-0 items-center gap-1 pl-2">
        <CommandPaletteTrigger />
        <OrganizationSwitcher
          hidePersonal={false}
          afterCreateOrganizationUrl="/"
          afterLeaveOrganizationUrl="/"
          afterSelectOrganizationUrl="/"
          afterSelectPersonalUrl="/"
          appearance={{
            elements: {
              rootBox: "flex items-center",
              organizationSwitcherTrigger:
                "h-8 gap-1.5 rounded-md px-2 text-[13px] hover:bg-accent",
              organizationSwitcherTriggerIcon: "text-muted-foreground",
            },
          }}
        />
        <LanguageSwitcher />
        <UserNav />
      </div>
    </header>
  )
}
