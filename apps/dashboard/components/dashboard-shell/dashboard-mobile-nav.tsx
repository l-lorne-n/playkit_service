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
  Settings,
  Users,
  X,
} from "lucide-react"
import { OrganizationSwitcher } from "@clerk/nextjs"
import { cn } from "@playkit/ui"
import { CommandPaletteTrigger } from "./command-palette"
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
import {
  GROUP_KEY_BY_TITLE,
  isLeafActive,
  isLeafActiveWithQuery,
  isModelsGroup,
  pathnameToGroup,
  slideVariants,
  type GroupKey,
  type NavLevel,
} from "./_drill-shared"
import { buildScopeUrl, parseScope, resolveScope } from "@/lib/dashboard/scope"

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

export function DashboardMobileNav({ titles }: Props) {
  const pathname = usePathname() ?? "/"
  const searchParams = useSearchParams()
  const t = useTranslations("dashboard.shell")

  const [isOpen, setIsOpen] = React.useState(false)
  const [navLevel, setNavLevel] = React.useState<NavLevel>("top")
  const [slideDirection, setSlideDirection] = React.useState<1 | -1>(1)

  // Same defense against vanish/reappear as in dashboard-sidebar.tsx:
  // base visibility on "user has games" (server data, stable across the
  // ?title=&channel= URL rewrite that TitleChannelSwitcher kicks off when
  // landing on a scope-free account page like /sdk). Link hrefs use the
  // resolved scope so title-scoped leaves stay clickable from those pages.
  const requestedScope = React.useMemo(
    () => parseScope(searchParams ?? new URLSearchParams()),
    [searchParams],
  )
  const resolvedScope = React.useMemo(
    () =>
      resolveScope(
        titles.map((p) => ({
          id: p.id,
          channels: p.channels.map((c) => ({ id: c.id })),
        })),
        requestedScope,
      ),
    [titles, requestedScope],
  )
  const hasChannel = Boolean(resolvedScope?.channelId)
  const channelId = resolvedScope?.channelId ?? null
  const withScope = React.useCallback(
    (href: string) => buildScopeUrl(href, resolvedScope ?? {}),
    [resolvedScope],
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
                  both children render simultaneously and overlap. The
                  overlay is closed most of the time, so the 200ms gap that
                  bit the desktop sidebar isn't perceptible here.
                  `initial={false}` so opening the overlay doesn't slide
                  the current level in from the side. */}
              <div className="relative overflow-hidden">
                <AnimatePresence initial={false} mode="wait" custom={slideDirection}>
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
                        scope={channelId}
                        onEnterSub={enterSubLevel}
                        onLeafClick={closeNav}
                        withScope={withScope}
                        t={t}
                      />
                    ) : (
                      <SubLevel
                        pathname={pathname}
                        searchParams={searchParams}
                        group={groupByKey.get(navLevel)}
                        navLevel={navLevel}
                        onBack={goBack}
                        onLeafClick={closeNav}
                        withScope={withScope}
                        t={t}
                      />
                    )}
                  </motion.div>
                </AnimatePresence>
              </div>

              {/* Footer — user, always in same place regardless of drill-down
                  level. Language preference lives on the account settings
                  page (/settings), not in the overlay footer. */}
              <div className="flex items-center justify-end border-t px-4 py-3">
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

    // Account zone — flat at top level (matches desktop sidebar). Leaves use
    // bare href (no withScope) since account pages are scope-free.
    if (key === "account") {
      for (const item of items) {
        rows.push(
          <LeafLink
            key={item.href}
            href={item.href}
            label={t(item.titleKey)}
            Icon={item.icon}
            active={isLeafActive(pathname, item.href)}
            onClick={onLeafClick}
          />,
        )
      }
      continue
    }

    // Multi-item group → drill-down button. Cover icon prefers `group.icon`
    // (set on model-capability groups whose items share generic Boxes /
    // FlaskConical icons) and falls back to items[0].icon.
    const CoverIcon = group.icon ?? items[0].icon
    rows.push(
      <DrillDownButton
        key={`__group_${key}`}
        label={t(group.titleKey)}
        Icon={CoverIcon}
        onClick={() => onEnterSub(key)}
      />,
    )
  }

  // Title-scoped 'Game Members' + 'Game Settings' pages — dynamic hrefs, not in
  // DASHBOARD_NAV.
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
      <LeafLink
        key="__game_settings"
        href={`/games/${scope}/settings`}
        label={t("sidebar.gameSettings")}
        Icon={Settings}
        active={isLeafActive(pathname, `/games/${scope}/settings`)}
        onClick={onLeafClick}
      />,
    )
  }

  return <div className="py-1">{rows}</div>
}

interface SubLevelProps {
  pathname: string
  searchParams: URLSearchParams | null
  group: DashboardNavGroup | undefined
  navLevel: NavLevel
  onBack: () => void
  onLeafClick: () => void
  withScope: (href: string) => string
  t: (key: string) => string
}

function SubLevel({
  pathname,
  searchParams,
  group,
  navLevel,
  onBack,
  onLeafClick,
  withScope,
  t,
}: SubLevelProps) {
  // Model capability sub-leaves share a pathname (`/models/<cap>`), so we
  // rely on `?tab=models|playground` to drive active state.
  const useQueryActive =
    navLevel !== "top" && isModelsGroup(navLevel as GroupKey)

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

      {group?.items.map((item) => {
        if (item.disabled) {
          return (
            <DisabledLeaf
              key={item.href}
              label={t(item.titleKey)}
              Icon={item.icon}
            />
          )
        }
        const active = useQueryActive
          ? isLeafActiveWithQuery(pathname, searchParams, item.href)
          : isLeafActive(pathname, item.href)
        return (
          <LeafLink
            key={item.href}
            href={withScope(item.href)}
            label={t(item.titleKey)}
            Icon={item.icon}
            active={active}
            onClick={onLeafClick}
          />
        )
      })}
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

interface DisabledLeafProps {
  label: string
  Icon: DashboardNavItem["icon"]
}

function DisabledLeaf({ label, Icon }: DisabledLeafProps) {
  return (
    <div className="flex w-full cursor-not-allowed items-center gap-3 px-4 py-3 text-sm opacity-40">
      <Icon className="size-[18px] shrink-0 text-muted-foreground" />
      <span className="flex-1 text-left text-muted-foreground">{label}</span>
    </div>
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
