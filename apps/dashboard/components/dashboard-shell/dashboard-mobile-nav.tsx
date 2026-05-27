"use client"

import * as React from "react"
import Link from "next/link"
import { usePathname, useSearchParams } from "next/navigation"
import { useTranslations } from "next-intl"
import { AnimatePresence, motion } from "framer-motion"
import {
  ChevronLeft,
  ChevronRight,
  Home,
  Menu,
  Users,
  X,
} from "lucide-react"
import { OrganizationSwitcher } from "@clerk/nextjs"
import { cn } from "@playkit/ui"
import { CommandPaletteTrigger } from "./command-palette"
import { LanguageSwitcher } from "@/components/language-switcher"
import { UserNav } from "@/components/user-nav"
import {
  TitleChannelSwitcher,
  type TitleOption,
} from "./title-channel-switcher"
import {
  DASHBOARD_NAV,
  type DashboardNavGroup,
  type DashboardNavItem,
} from "./dashboard-nav-data"
import { buildScopeUrl, parseScope } from "@/lib/dashboard/scope"

interface Props {
  titles: TitleOption[]
}

/**
 * Mobile navigation — port of PlayKit-DeveloperPortal's
 * `dashboard-mobile-nav.tsx` drill-down pattern, adapted to Services' route +
 * grouped nav-data structure.
 *
 * Surfaces:
 *  - Bottom floating pill bar (always visible on mobile)
 *      [ Cmd+K search ] [ menu / X ]
 *  - Full-screen overlay (toggled by menu button):
 *      org + title/channel switchers
 *      animated nav body — Portal-style horizontal slide between levels:
 *        top  →  one of: models / observe / configure / monetize / microbackend / account
 *      lang + user nav footer
 *
 * NavLevel state machine:
 *  - `setNavLevel(group)` + `slideDirection = 1` → slide left into sub-level
 *  - `goBack()` always returns to "top" with `slideDirection = -1`
 *  - pathname → level useEffect: opening the overlay restores the user to the
 *    correct sub-level matching their current page (e.g. on /monetize/iap → opens
 *    pre-pointed at monetize sub-level)
 *
 * Group-level nav items (those with >1 child) become drill-down "cover"
 * buttons in the top level; groups with 0 or 1 child collapse straight into
 * the top level as leaf items. Title-scoped groups are hidden entirely when
 * no channel is selected (mirrors desktop sidebar).
 */

type GroupKey =
  | "models"
  | "observe"
  | "configure"
  | "monetize"
  | "microbackend"
  | "account"

type NavLevel = "top" | GroupKey

/** Map sidebar group titleKey → NavLevel key (drives drill-down identity). */
const GROUP_KEY_BY_TITLE: Record<string, GroupKey> = {
  "sidebar.group.models": "models",
  "sidebar.group.observe": "observe",
  "sidebar.group.configure": "configure",
  "sidebar.group.monetize": "monetize",
  "sidebar.group.microbackend": "microbackend",
  "sidebar.group.account": "account",
}

/** Maps a URL pathname back to which group it lives in (for level restore). */
function pathnameToGroup(pathname: string): NavLevel {
  for (const group of DASHBOARD_NAV) {
    if (!group.titleKey) continue
    const key = GROUP_KEY_BY_TITLE[group.titleKey]
    if (!key) continue
    for (const item of group.items) {
      if (item.href === "/" ? pathname === "/" : pathname.startsWith(item.href)) {
        return key
      }
    }
  }
  return "top"
}

function isLeafActive(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/"
  return pathname === href || pathname.startsWith(`${href}/`)
}

// Animation variants — bi-directional horizontal slide. direction > 0 means
// "entering a sub-level" (slide right→left); direction < 0 means "going back"
// (slide left→right). The same value powers exit so two motion children
// always slide as if they were one timeline.
const slideVariants = {
  enter: (direction: number) => ({
    x: direction > 0 ? "100%" : "-100%",
    opacity: 0,
  }),
  center: { x: 0, opacity: 1 },
  exit: (direction: number) => ({
    x: direction > 0 ? "-100%" : "100%",
    opacity: 0,
  }),
}

export function DashboardMobileNav({ titles }: Props) {
  const pathname = usePathname() ?? "/"
  const searchParams = useSearchParams()
  const t = useTranslations("dashboard.shell")

  const [isOpen, setIsOpen] = React.useState(false)
  const [navLevel, setNavLevel] = React.useState<NavLevel>("top")
  const [slideDirection, setSlideDirection] = React.useState<1 | -1>(1)

  const scope = React.useMemo(
    () => parseScope(searchParams ?? new URLSearchParams()),
    [searchParams],
  )
  const hasChannel = Boolean(scope.channelId)
  const withScope = React.useCallback(
    (href: string) => buildScopeUrl(href, scope),
    [scope],
  )

  // pathname → level sync. Forward-only since we always come from a previous
  // page render, not a back gesture.
  React.useEffect(() => {
    const level = pathnameToGroup(pathname)
    if (level !== navLevel) {
      setSlideDirection(1)
      setNavLevel(level)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname])

  // Reset level after overlay closes — gives the exit animation 250ms to play,
  // then snaps state back to whatever the URL says (so re-opening starts in
  // the right place).
  React.useEffect(() => {
    if (!isOpen) {
      const timer = setTimeout(() => {
        setNavLevel(pathnameToGroup(pathname))
        setSlideDirection(1)
      }, 250)
      return () => clearTimeout(timer)
    }
  }, [isOpen, pathname])

  // ESC closes overlay.
  React.useEffect(() => {
    if (!isOpen) return
    const h = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsOpen(false)
    }
    window.addEventListener("keydown", h)
    return () => window.removeEventListener("keydown", h)
  }, [isOpen])

  // Scroll lock when overlay is open.
  React.useEffect(() => {
    if (!isOpen) return
    const prev = document.body.style.overflow
    document.body.style.overflow = "hidden"
    return () => {
      document.body.style.overflow = prev
    }
  }, [isOpen])

  const closeNav = React.useCallback(() => setIsOpen(false), [])
  const goBack = React.useCallback(() => {
    setSlideDirection(-1)
    setNavLevel("top")
  }, [])
  const enterSubLevel = React.useCallback((key: GroupKey) => {
    setSlideDirection(1)
    setNavLevel(key)
  }, [])

  // Title-scoped groups (`requiresScope=true`) only render when channelId is
  // set — same logic the desktop sidebar uses.
  const visibleGroups = React.useMemo(
    () => DASHBOARD_NAV.filter((g) => !g.requiresScope || hasChannel),
    [hasChannel],
  )

  const groupByKey = React.useMemo(() => {
    const map = new Map<GroupKey, DashboardNavGroup>()
    for (const g of visibleGroups) {
      if (!g.titleKey) continue
      const key = GROUP_KEY_BY_TITLE[g.titleKey]
      if (key) map.set(key, g)
    }
    return map
  }, [visibleGroups])

  return (
    <div className="md:hidden">
      {/* ============================================================ */}
      {/* Navigation Overlay                                            */}
      {/* ============================================================ */}
      <AnimatePresence>
        {isOpen && (
          <>
            {/* Backdrop — starts below the h-12 header so the header stays
                tappable even while drilling. */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="fixed inset-0 top-12 z-40 bg-black/25"
              onClick={closeNav}
            />

            {/* Panel — small downward reveal, NOT a full slide-up sheet.
                Total height is capped so the bottom pill bar stays visible. */}
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.2, ease: [0.4, 0, 0.2, 1] }}
              className="fixed left-0 right-0 top-12 z-50 max-h-[78dvh] overflow-y-auto overscroll-contain border-b bg-background shadow-2xl"
            >
              {/* Org + Title/Channel switchers — sticky region above the
                  sliding nav body. */}
              <div className="flex flex-col gap-2 border-b px-3 py-3">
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

              {/* Animated level container — AnimatePresence mode="wait" so the
                  exiting level finishes before the new one enters; otherwise
                  both children render simultaneously and overlap. */}
              <div className="relative overflow-hidden">
                <AnimatePresence mode="wait" custom={slideDirection}>
                  <motion.div
                    key={navLevel}
                    custom={slideDirection}
                    variants={slideVariants}
                    initial="enter"
                    animate="center"
                    exit="exit"
                    transition={{ duration: 0.2, ease: "easeInOut" }}
                  >
                    {navLevel === "top" ? (
                      <TopLevel
                        pathname={pathname}
                        groups={visibleGroups}
                        hasChannel={hasChannel}
                        scope={scope.channelId ?? null}
                        onEnterSub={enterSubLevel}
                        onLeafClick={closeNav}
                        withScope={withScope}
                        t={t}
                      />
                    ) : (
                      <SubLevel
                        pathname={pathname}
                        group={groupByKey.get(navLevel)}
                        onBack={goBack}
                        onLeafClick={closeNav}
                        withScope={withScope}
                        t={t}
                      />
                    )}
                  </motion.div>
                </AnimatePresence>
              </div>

              {/* Footer — lang + user, always in same place regardless of
                  drill-down level. */}
              <div className="flex items-center justify-between border-t px-4 py-3">
                <LanguageSwitcher />
                <UserNav />
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* ============================================================ */}
      {/* Bottom Floating Pill Bar                                      */}
      {/* ============================================================ */}
      <div
        className="fixed bottom-4 left-4 right-4 z-50"
        style={{ paddingBottom: "env(safe-area-inset-bottom, 0px)" }}
      >
        <div className="flex h-12 items-center gap-3 rounded-full border border-border/50 bg-background/90 px-4 shadow-lg backdrop-blur-xl">
          <CommandPaletteTrigger className="h-9 flex-1 justify-start gap-2 border-0 bg-transparent px-2 text-[13px] text-muted-foreground hover:bg-transparent" />

          <button
            type="button"
            aria-label={isOpen ? t("mobileNav.closeMenu") : t("mobileNav.openMenu")}
            onClick={() => setIsOpen((p) => !p)}
            className="flex size-9 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:text-foreground active:bg-accent/50"
          >
            <AnimatePresence mode="wait">
              {isOpen ? (
                <motion.span
                  key="close"
                  initial={{ rotate: -90, opacity: 0 }}
                  animate={{ rotate: 0, opacity: 1 }}
                  exit={{ rotate: 90, opacity: 0 }}
                  transition={{ duration: 0.15 }}
                  className="flex"
                >
                  <X className="size-5" />
                </motion.span>
              ) : (
                <motion.span
                  key="menu"
                  initial={{ rotate: 90, opacity: 0 }}
                  animate={{ rotate: 0, opacity: 1 }}
                  exit={{ rotate: -90, opacity: 0 }}
                  transition={{ duration: 0.15 }}
                  className="flex"
                >
                  <Menu className="size-5" />
                </motion.span>
              )}
            </AnimatePresence>
          </button>
        </div>
      </div>
    </div>
  )
}

// ============================================================
// Sub-components
// ============================================================

interface TopLevelProps {
  pathname: string
  groups: DashboardNavGroup[]
  hasChannel: boolean
  scope: string | null
  onEnterSub: (key: GroupKey) => void
  onLeafClick: () => void
  withScope: (href: string) => string
  t: (key: string) => string
}

function TopLevel({
  pathname,
  groups,
  hasChannel,
  scope,
  onEnterSub,
  onLeafClick,
  withScope,
  t,
}: TopLevelProps) {
  const rows: React.ReactNode[] = []

  // Always-visible Overview shortcut as the very first row.
  rows.push(
    <LeafLink
      key="__overview"
      href={withScope("/")}
      label={t("sidebar.overview")}
      Icon={Home}
      active={pathname === "/"}
      onClick={onLeafClick}
    />,
  )

  for (const group of groups) {
    // Items with href === "/" are the Overview row we already rendered.
    const items = group.items.filter((i) => i.href !== "/")
    if (items.length === 0) continue

    if (!group.titleKey) {
      // Ungrouped: render flat.
      for (const item of items) {
        rows.push(
          <LeafLink
            key={item.href}
            href={withScope(item.href)}
            label={t(item.titleKey)}
            Icon={item.icon}
            active={isLeafActive(pathname, item.href)}
            onClick={onLeafClick}
          />,
        )
      }
      continue
    }

    const key = GROUP_KEY_BY_TITLE[group.titleKey]
    if (!key) {
      // Unmapped group — flat fallback.
      for (const item of items) {
        rows.push(
          <LeafLink
            key={item.href}
            href={withScope(item.href)}
            label={t(item.titleKey)}
            Icon={item.icon}
            active={isLeafActive(pathname, item.href)}
            onClick={onLeafClick}
          />,
        )
      }
      continue
    }

    // Single-item group → flatten.
    if (items.length === 1) {
      const item = items[0]
      rows.push(
        <LeafLink
          key={item.href}
          href={withScope(item.href)}
          label={t(item.titleKey)}
          Icon={item.icon}
          active={isLeafActive(pathname, item.href)}
          onClick={onLeafClick}
        />,
      )
      continue
    }

    // Multi-item group → drill-down button (uses first item's icon as the
    // group's visual identity, matching how the sidebar does it).
    rows.push(
      <DrillDownButton
        key={`__group_${key}`}
        label={t(group.titleKey)}
        Icon={items[0].icon}
        onClick={() => onEnterSub(key)}
      />,
    )
  }

  // Title-scoped 'Game Members' page — dynamic href, not in DASHBOARD_NAV.
  if (hasChannel && scope) {
    rows.push(
      <LeafLink
        key="__game_members"
        href={`/games/${scope}/members`}
        label={t("sidebar.gameMembers")}
        Icon={Users}
        active={isLeafActive(pathname, `/games/${scope}/members`)}
        onClick={onLeafClick}
      />,
    )
  }

  return <div className="py-1">{rows}</div>
}

interface SubLevelProps {
  pathname: string
  group: DashboardNavGroup | undefined
  onBack: () => void
  onLeafClick: () => void
  withScope: (href: string) => string
  t: (key: string) => string
}

function SubLevel({
  pathname,
  group,
  onBack,
  onLeafClick,
  withScope,
  t,
}: SubLevelProps) {
  return (
    <div className="py-1">
      <button
        type="button"
        onClick={onBack}
        className="flex w-full items-center gap-2 px-4 py-3 text-sm font-medium text-foreground active:bg-accent/50"
      >
        <ChevronLeft className="size-4" />
        <span>{group?.titleKey ? t(group.titleKey) : t("sidebar.overview")}</span>
      </button>

      {group?.items.map((item) => (
        <LeafLink
          key={item.href}
          href={withScope(item.href)}
          label={t(item.titleKey)}
          Icon={item.icon}
          active={isLeafActive(pathname, item.href)}
          onClick={onLeafClick}
        />
      ))}
    </div>
  )
}

interface LeafLinkProps {
  href: string
  label: string
  Icon: DashboardNavItem["icon"]
  active: boolean
  onClick: () => void
}

function LeafLink({ href, label, Icon, active, onClick }: LeafLinkProps) {
  return (
    <Link
      href={href}
      onClick={onClick}
      className={cn(
        "relative flex w-full items-center gap-3 px-4 py-3 text-sm transition-colors active:bg-accent/50",
        active
          ? "text-foreground"
          : "text-muted-foreground hover:text-foreground",
      )}
    >
      {active && (
        <div className="absolute left-0 top-1/2 h-5 w-0.5 -translate-y-1/2 rounded-r bg-primary" />
      )}
      <Icon
        className={cn(
          "size-[18px] shrink-0",
          active ? "text-primary" : "text-muted-foreground",
        )}
      />
      <span className="flex-1 text-left">{label}</span>
    </Link>
  )
}

interface DrillDownButtonProps {
  label: string
  Icon: DashboardNavItem["icon"]
  onClick: () => void
}

function DrillDownButton({ label, Icon, onClick }: DrillDownButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="relative flex w-full items-center gap-3 px-4 py-3 text-sm text-muted-foreground transition-colors hover:text-foreground active:bg-accent/50"
    >
      <Icon className="size-[18px] shrink-0 text-muted-foreground" />
      <span className="flex-1 text-left">{label}</span>
      <ChevronRight className="size-4 text-muted-foreground/60" />
    </button>
  )
}
