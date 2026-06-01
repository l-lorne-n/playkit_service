"use client"

import * as React from "react"
import Link from "next/link"
import { usePathname, useSearchParams } from "next/navigation"
import { useTranslations } from "next-intl"
import { AnimatePresence, motion } from "framer-motion"
import { OrganizationSwitcher } from "@clerk/nextjs"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  cn,
} from "@playkit/ui"
import {
  ChevronLeft,
  ChevronRight,
  Home,
  Settings,
  Users,
} from "lucide-react"
import { UserNav } from "@/components/user-nav"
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
import type { TitleOption } from "./title-channel-switcher"

/**
 * Desktop dashboard sidebar with Portal-style drill-down: shares the same
 * NavLevel state machine with `dashboard-mobile-nav.tsx` (see
 * `_drill-shared.ts`).
 *
 * Top-level layout:
 *   1. Brand row (header).
 *   2. Models zone — 4 capability drills (Text / Image / Voice / 3D). Each
 *      drills into a sub-level with `Models list` + `Playground` leaves.
 *   3. Title-scoped zone (only when ?channel= is set):
 *        Overview leaf, Observe / Configure / Monetize / Microbackend drills,
 *        Game Members leaf.
 *   4. Account zone — Tokens / SDK / Wallet / Org / Settings (always flat).
 *
 * `collapsible="none"` per plan PR7: slide-drill + icon-only collapse conflict
 * (icon mode has no room for chevron, back label, or sub-level rendering).
 */
interface DashboardSidebarProps {
  titles: TitleOption[]
}

export function DashboardSidebar({ titles }: DashboardSidebarProps) {
  const pathname = usePathname() ?? "/"
  const searchParams = useSearchParams()
  const t = useTranslations("dashboard.shell")

  // Visibility is keyed on "user has at least one game", not on "current URL
  // happens to carry ?channel=". The two were tied earlier — clicking SDK
  // (or any account-level link) stripped scope from the URL, the sidebar
  // briefly read hasChannel=false and dropped the title-scoped section,
  // then TitleChannelSwitcher's effect added ?title=&channel= back and the
  // section reappeared. That window is the vanish/reappear the user saw.
  //
  // For link generation we use `resolveScope` (the same helper the switcher
  // uses), which falls back to the first game when URL scope is absent.
  // So title-scoped leaves remain clickable from account pages.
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
    (href: string) =>
      buildScopeUrl(
        href,
        resolvedScope ?? {},
      ),
    [resolvedScope],
  )

  const [navLevel, setNavLevel] = React.useState<NavLevel>(() =>
    pathnameToGroup(pathname),
  )
  const [slideDirection, setSlideDirection] = React.useState<1 | -1>(1)

  // Sync drill level when URL changes (deep link or sub-leaf click navigating
  // to another capability). Forward direction always — coming from a route
  // change, not a user-initiated back gesture.
  React.useEffect(() => {
    const level = pathnameToGroup(pathname)
    if (level !== navLevel) {
      setSlideDirection(1)
      setNavLevel(level)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname])

  const enterSubLevel = React.useCallback((key: GroupKey) => {
    setSlideDirection(1)
    setNavLevel(key)
  }, [])

  const goBack = React.useCallback(() => {
    setSlideDirection(-1)
    setNavLevel("top")
  }, [])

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
    <Sidebar collapsible="none" variant="inset">
      {/*
        Top-left: organization switcher (replaces the old PlayKit brand row).
        Home is still reachable via the "PlayKit" link in the desktop header.
        Full-width trigger so the org row fills the sidebar header like Linear /
        Vercel workspace switchers.
      */}
      <SidebarHeader className="px-1.5">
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
                "w-full justify-start gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-accent",
              organizationSwitcherTriggerIcon: "text-muted-foreground ml-auto",
            },
          }}
        />
      </SidebarHeader>

      <SidebarContent className="overflow-hidden">
        {/*
          AnimatePresence intentionally has NO `mode` prop. `mode="wait"`
          held the exiting level for its full 200ms exit before mounting the
          enterer — net effect was a ~400ms blank gap on every cross-group
          navigation, which the user reads as "section flickers and then
          reappears." Default mode lets exit+enter overlap; the motion.div
          is positioned absolute so the two children share the same slot
          during the swap instead of stacking vertically.
          `initial={false}` skips the first-ever-mount slide so the sidebar
          renders settled on first paint.
        */}
        <div className="relative h-full overflow-hidden">
          <AnimatePresence initial={false} custom={slideDirection}>
            <motion.div
              key={navLevel}
              custom={slideDirection}
              variants={slideVariants}
              initial="enter"
              animate="center"
              exit="exit"
              transition={{ duration: 0.2, ease: "easeInOut" }}
              className="absolute inset-0 flex flex-col overflow-y-auto"
            >
              {navLevel === "top" ? (
                <TopLevel
                  pathname={pathname}
                  groups={visibleGroups}
                  hasChannel={hasChannel}
                  channelId={channelId}
                  onEnterSub={enterSubLevel}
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
                  withScope={withScope}
                  t={t}
                />
              )}
            </motion.div>
          </AnimatePresence>
        </div>
      </SidebarContent>

      {/* Bottom-left: the user avatar + name. Clicking it opens the customized
          Clerk menu (我的钱包 / 组织设置 / 账户设置) — see UserNav. */}
      <SidebarFooter className="border-t px-1.5 py-2">
        <UserNav showName />
      </SidebarFooter>
    </Sidebar>
  )
}

// ============================================================
// Sub-components
// ============================================================

interface TopLevelProps {
  pathname: string
  groups: DashboardNavGroup[]
  hasChannel: boolean
  channelId: string | null
  onEnterSub: (key: GroupKey) => void
  withScope: (href: string) => string
  t: (key: string) => string
}

function TopLevel({
  pathname,
  groups,
  hasChannel,
  channelId,
  onEnterSub,
  withScope,
  t,
}: TopLevelProps) {
  const rowsOverview: React.ReactNode[] = []
  const rowsModels: React.ReactNode[] = []
  const rowsTitle: React.ReactNode[] = []
  const rowsAccount: React.ReactNode[] = []

  for (const group of groups) {
    const items = group.items.filter((i) => i.href !== "/")
    const hasOverviewLeaf = group.items.some((i) => i.href === "/")
    const titleKey = group.titleKey
    const key = titleKey ? GROUP_KEY_BY_TITLE[titleKey] : null

    // Title-scoped Overview row (titleKey null + "/" item). Rendered at the
    // very top of the nav (before the model capabilities), so the order is
    // 概览 → 文本/图像/语音/文字/3D → 观测/配置/… .
    if (!titleKey && hasOverviewLeaf) {
      rowsOverview.push(
        <LeafLink
          key="__overview"
          href={withScope("/")}
          label={t("sidebar.overview")}
          Icon={Home}
          active={pathname === "/"}
        />,
      )
      for (const item of items) {
        rowsTitle.push(
          <LeafLink
            key={item.href}
            href={withScope(item.href)}
            label={t(item.titleKey)}
            Icon={item.icon}
            active={isLeafActive(pathname, item.href)}
          />,
        )
      }
      continue
    }

    if (!key) {
      // Unmapped group — flat fallback into rowsAccount.
      for (const item of items) {
        rowsAccount.push(
          <LeafLink
            key={item.href}
            href={withScope(item.href)}
            label={t(item.titleKey)}
            Icon={item.icon}
            active={isLeafActive(pathname, item.href)}
          />,
        )
      }
      continue
    }

    if (key === "account") {
      // Account zone: always flat (outlet shortcuts stay visible).
      // Account leaves are scope-free — do NOT call withScope here, otherwise
      // ?channel= would leak in and e.g. `/settings` would render the
      // game-scoped settings page instead of the account settings page.
      for (const item of items) {
        rowsAccount.push(
          <LeafLink
            key={item.href}
            href={item.href}
            label={t(item.titleKey)}
            Icon={item.icon}
            active={isLeafActive(pathname, item.href)}
          />,
        )
      }
      continue
    }

    // Multi-item group → drill-in cover button. Cover icon prefers
    // `group.icon` (set for model capabilities where items share generic
    // List/Playground icons) and falls back to items[0].icon.
    const CoverIcon = group.icon ?? items[0]?.icon
    if (!CoverIcon) continue

    const drill = (
      <DrillDownButton
        key={`__group_${key}`}
        label={t(titleKey!)}
        Icon={CoverIcon}
        onClick={() => onEnterSub(key)}
      />
    )
    if (isModelsGroup(key)) {
      rowsModels.push(drill)
    } else {
      rowsTitle.push(drill)
    }
  }

  // Title-scoped Game Members + Game Settings leaves (dynamic hrefs, not in
  // DASHBOARD_NAV).
  if (hasChannel && channelId) {
    rowsTitle.push(
      <LeafLink
        key="__game_members"
        href={`/games/${channelId}/members`}
        label={t("sidebar.gameMembers")}
        Icon={Users}
        active={isLeafActive(pathname, `/games/${channelId}/members`)}
      />,
      <LeafLink
        key="__game_settings"
        href={`/games/${channelId}/settings`}
        label={t("sidebar.gameSettings")}
        Icon={Settings}
        active={isLeafActive(pathname, `/games/${channelId}/settings`)}
      />,
    )
  }

  return (
    <SidebarMenu className="gap-0.5 px-1.5 py-2">
      {rowsOverview}
      {rowsOverview.length > 0 && rowsModels.length > 0 ? <Separator /> : null}
      {rowsModels}
      {rowsModels.length > 0 && rowsTitle.length > 0 ? <Separator /> : null}
      {rowsTitle}
      {(rowsModels.length > 0 || rowsTitle.length > 0) &&
      rowsAccount.length > 0 ? (
        <Separator />
      ) : null}
      {rowsAccount}
    </SidebarMenu>
  )
}

interface SubLevelProps {
  pathname: string
  searchParams: URLSearchParams | null
  group: DashboardNavGroup | undefined
  navLevel: NavLevel
  onBack: () => void
  withScope: (href: string) => string
  t: (key: string) => string
}

function SubLevel({
  pathname,
  searchParams,
  group,
  navLevel,
  onBack,
  withScope,
  t,
}: SubLevelProps) {
  // Model capabilities use `?tab=models|playground` to drive active state
  // since both leaves under one capability share the same pathname.
  const useQueryActive =
    navLevel !== "top" && isModelsGroup(navLevel as GroupKey)

  return (
    <SidebarMenu className="gap-0.5 px-1.5 py-2">
      <SidebarMenuItem>
        <SidebarMenuButton onClick={onBack} className="mb-1">
          <ChevronLeft className="size-4" />
          <span className="font-medium">
            {group?.titleKey ? t(group.titleKey) : t("sidebar.overview")}
          </span>
        </SidebarMenuButton>
      </SidebarMenuItem>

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
        // Model capability leaves keep `?tab=` raw — withScope (which only
        // touches title/channel) doesn't strip it. Non-models groups never
        // carry `?` so this is a no-op for them.
        return (
          <LeafLink
            key={item.href}
            href={withScope(item.href)}
            label={t(item.titleKey)}
            Icon={item.icon}
            active={active}
          />
        )
      })}
    </SidebarMenu>
  )
}

interface LeafLinkProps {
  href: string
  label: string
  Icon: DashboardNavItem["icon"]
  active: boolean
}

function LeafLink({ href, label, Icon, active }: LeafLinkProps) {
  return (
    <SidebarMenuItem>
      <SidebarMenuButton
        asChild
        isActive={active}
        tooltip={label}
        className="relative"
      >
        <Link href={href}>
          {active && (
            <span
              aria-hidden
              className="absolute left-0 top-1/2 h-4 w-0.5 -translate-y-1/2 rounded-r bg-primary"
            />
          )}
          <Icon
            className={cn(
              "size-4",
              active ? "text-primary" : "text-muted-foreground",
            )}
          />
          <span>{label}</span>
        </Link>
      </SidebarMenuButton>
    </SidebarMenuItem>
  )
}

interface DrillDownButtonProps {
  label: string
  Icon: DashboardNavItem["icon"]
  onClick: () => void
}

function DrillDownButton({ label, Icon, onClick }: DrillDownButtonProps) {
  return (
    <SidebarMenuItem>
      <SidebarMenuButton onClick={onClick} tooltip={label}>
        <Icon className="size-4 text-muted-foreground" />
        <span className="flex-1 text-left">{label}</span>
        <ChevronRight className="size-4 text-muted-foreground/60" />
      </SidebarMenuButton>
    </SidebarMenuItem>
  )
}

interface DisabledLeafProps {
  label: string
  Icon: DashboardNavItem["icon"]
}

function DisabledLeaf({ label, Icon }: DisabledLeafProps) {
  return (
    <SidebarMenuItem>
      <SidebarMenuButton
        disabled
        tooltip={label}
        className="cursor-not-allowed opacity-40"
      >
        <Icon className="size-4 text-muted-foreground" />
        <span>{label}</span>
      </SidebarMenuButton>
    </SidebarMenuItem>
  )
}

function Separator() {
  return <div role="separator" className="my-1.5 h-px bg-border/60" />
}
