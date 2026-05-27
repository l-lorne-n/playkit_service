"use client"

import * as React from "react"
import Link from "next/link"
import { usePathname, useSearchParams } from "next/navigation"
import { useTranslations } from "next-intl"
import { motion, AnimatePresence } from "framer-motion"
import { Menu, X, Search } from "lucide-react"
import { OrganizationSwitcher } from "@clerk/nextjs"
import { Button, cn } from "@playkit/ui"
import { CommandPaletteTrigger } from "./command-palette"
import { LanguageSwitcher } from "@/components/language-switcher"
import { UserNav } from "@/components/user-nav"
import {
  TitleChannelSwitcher,
  type TitleOption,
} from "./title-channel-switcher"
import { DASHBOARD_NAV } from "./dashboard-nav-data"
import { buildScopeUrl, parseScope } from "@/lib/dashboard/scope"

interface Props {
  titles: TitleOption[]
}

function isActive(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/"
  return pathname === href || pathname.startsWith(`${href}/`)
}

/**
 * Mobile navigation — Portal-style.
 *
 * Two surfaces (both `md:hidden`):
 *  - **Bottom floating bar**: persistent search (CommandPalette) + menu CTA
 *  - **Full-screen overlay**: opens when menu tapped; mirrors sidebar
 *    structure (org switcher → title/channel → grouped nav items → utilities)
 *
 * The overlay uses Framer Motion's `AnimatePresence` so backdrop + content
 * exit cleanly when toggled. Tapping a nav item auto-closes (avoids the user
 * getting stuck inside the overlay on the new page).
 *
 * Replaces shadcn's Sheet-based mobile sidebar that came with the Sidebar
 * primitive; SidebarTrigger in the desktop header still opens that Sheet on
 * mobile if it's mounted, so we **don't render this component on desktop**
 * (md+ uses the proper sidebar).
 */
export function DashboardMobileNav({ titles }: Props) {
  const [open, setOpen] = React.useState(false)
  const pathname = usePathname() ?? "/"
  const searchParams = useSearchParams()
  const t = useTranslations("dashboard.shell")

  const scope = React.useMemo(
    () => parseScope(searchParams ?? new URLSearchParams()),
    [searchParams],
  )
  const hasChannel = Boolean(scope.channelId)
  const withScope = React.useCallback(
    (href: string) => buildScopeUrl(href, scope),
    [scope],
  )

  // Close overlay on ESC.
  React.useEffect(() => {
    if (!open) return
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false)
    }
    window.addEventListener("keydown", handler)
    return () => window.removeEventListener("keydown", handler)
  }, [open])

  // Lock body scroll when overlay is open.
  React.useEffect(() => {
    if (!open) return
    const prev = document.body.style.overflow
    document.body.style.overflow = "hidden"
    return () => {
      document.body.style.overflow = prev
    }
  }, [open])

  const visibleGroups = React.useMemo(
    () => DASHBOARD_NAV.filter((g) => !g.requiresScope || hasChannel),
    [hasChannel],
  )

  const close = React.useCallback(() => setOpen(false), [])

  return (
    <>
      {/* Bottom floating bar */}
      <div
        className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-between gap-3 border-t bg-background/95 px-4 py-2 backdrop-blur supports-[backdrop-filter]:bg-background/60 md:hidden"
        style={{ paddingBottom: "max(0.5rem, env(safe-area-inset-bottom))" }}
      >
        <CommandPaletteTrigger className="flex h-10 flex-1 items-center justify-start gap-2 rounded-full border bg-background px-4 text-sm text-muted-foreground" />
        <Button
          variant="default"
          size="icon"
          aria-label={t("mobileNav.openMenu")}
          className="h-10 w-10 shrink-0 rounded-full"
          onClick={() => setOpen(true)}
        >
          <Menu className="h-5 w-5" />
        </Button>
      </div>

      {/* Full-screen overlay */}
      <AnimatePresence>
        {open && (
          <>
            <motion.div
              key="backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={close}
              className="fixed inset-0 z-40 bg-background/80 backdrop-blur-sm md:hidden"
            />
            <motion.div
              key="panel"
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "tween", duration: 0.25, ease: [0.4, 0, 0.2, 1] }}
              className="fixed inset-0 z-50 flex flex-col bg-background md:hidden"
            >
              {/* Top: close + org + title/channel */}
              <div className="flex items-center justify-between border-b px-4 py-3">
                <div className="text-sm font-semibold">{t("sidebar.brand")}</div>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={t("mobileNav.closeMenu")}
                  onClick={close}
                  className="h-8 w-8"
                >
                  <X className="h-5 w-5" />
                </Button>
              </div>

              <div className="flex flex-col gap-2 border-b px-4 py-3">
                <OrganizationSwitcher
                  hidePersonal={false}
                  afterCreateOrganizationUrl="/"
                  afterLeaveOrganizationUrl="/"
                  afterSelectOrganizationUrl="/"
                  afterSelectPersonalUrl="/"
                  appearance={{
                    elements: {
                      rootBox: "w-full",
                      organizationSwitcherTrigger:
                        "w-full justify-start gap-2 rounded-md border px-3 py-2 text-sm hover:bg-accent",
                    },
                  }}
                />
                <TitleChannelSwitcher titles={titles} />
              </div>

              {/* Scrollable nav */}
              <nav className="flex-1 overflow-y-auto px-2 py-3">
                {visibleGroups.map((group, idx) => (
                  <div key={group.titleKey ?? `group-${idx}`} className="mb-4">
                    {group.titleKey ? (
                      <div className="mb-1 px-3 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                        {t(group.titleKey)}
                      </div>
                    ) : null}
                    <div className="flex flex-col">
                      {group.items.map((item) => {
                        const active = isActive(pathname, item.href)
                        return (
                          <Link
                            key={item.href}
                            href={withScope(item.href)}
                            onClick={close}
                            className={cn(
                              "flex items-center gap-3 rounded-md px-3 py-2.5 text-[14px] transition-colors",
                              active
                                ? "bg-accent font-medium text-foreground"
                                : "text-muted-foreground hover:bg-accent/50",
                            )}
                          >
                            <item.icon className="size-4 shrink-0" />
                            <span>{t(item.titleKey)}</span>
                          </Link>
                        )
                      })}
                    </div>
                  </div>
                ))}
              </nav>

              {/* Bottom: lang + user */}
              <div className="flex items-center justify-between border-t px-4 py-3">
                <LanguageSwitcher />
                <UserNav />
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </>
  )
}
