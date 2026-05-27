"use client"

import * as React from "react"
import Link from "next/link"
import { usePathname, useSearchParams } from "next/navigation"
import { useTranslations } from "next-intl"
import { useUser, useClerk } from "@clerk/nextjs"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@playkit/ui"
import { LogOut, UserCircle, Gamepad2, Users, Settings, ChevronsUpDown } from "lucide-react"
import { DASHBOARD_NAV } from "./dashboard-nav-data"
import { buildScopeUrl, parseScope } from "@/lib/dashboard/scope"

function isActive(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/"
  return pathname === href || pathname.startsWith(`${href}/`)
}

/**
 * Dashboard sidebar — Portal-style nested IA + Linear-style collapse behavior.
 *
 * Sections (top→bottom):
 *   1. Models     — platform-level, always visible (Text/Image/Voice/3D)
 *   2. Title-scoped — Overview / Observe / Configure / Monetize / Microbackend
 *      hidden when no ?channel= in URL (no game selected)
 *   3. Account-level — Tokens / SDK / Wallet / Organization / Settings
 *
 * Active item visual: left 2px primary edge + soft bg tint (handled by the
 * shadcn Sidebar primitive's data-[active=true] styling).
 *
 * Scope carry: every internal link preserves `?title=&channel=` via
 * `buildScopeUrl`. Without this the user gets bounced back through the
 * resolveScope redirect dance whenever they navigate between configure pages.
 */
export function DashboardSidebar() {
  const { user } = useUser()
  const { signOut } = useClerk()
  const { state } = useSidebar()
  const pathname = usePathname() ?? "/"
  const searchParams = useSearchParams()
  const t = useTranslations("dashboard.shell")
  const isCollapsed = state === "collapsed"

  const scope = React.useMemo(
    () => parseScope(searchParams ?? new URLSearchParams()),
    [searchParams],
  )
  const hasChannel = Boolean(scope.channelId)
  const withScope = React.useCallback(
    (href: string) => buildScopeUrl(href, scope),
    [scope],
  )

  // Skip title-scoped groups entirely when no channel is selected. Avoids
  // showing "Configure" with all items in a dead/grayed state which hides the
  // simpler "Models + Account" path the user can actually take right now.
  const visibleGroups = React.useMemo(
    () => DASHBOARD_NAV.filter((g) => !g.requiresScope || hasChannel),
    [hasChannel],
  )

  return (
    <Sidebar collapsible="icon" variant="inset">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" asChild>
              <Link href={withScope("/")}>
                <div className="flex aspect-square size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                  <Gamepad2 className="size-4" />
                </div>
                {!isCollapsed ? (
                  <div className="flex flex-1 flex-col gap-0.5 leading-none text-left">
                    <span className="text-sm font-semibold">PlayKit</span>
                    <span className="text-xs text-muted-foreground">
                      {t("sidebar.brandSubtitle")}
                    </span>
                  </div>
                ) : null}
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent>
        {visibleGroups.map((group, idx) => (
          <SidebarGroup key={group.titleKey ?? `group-${idx}`}>
            {group.titleKey && !isCollapsed ? (
              <SidebarGroupLabel>{t(group.titleKey)}</SidebarGroupLabel>
            ) : null}
            <SidebarGroupContent>
              <SidebarMenu>
                {group.items.map((item) => (
                  <SidebarMenuItem key={`${group.titleKey}-${item.href}`}>
                    <SidebarMenuButton
                      asChild
                      isActive={isActive(pathname, item.href)}
                      tooltip={t(item.titleKey)}
                    >
                      <Link href={withScope(item.href)}>
                        <item.icon className="size-4" />
                        {!isCollapsed ? <span>{t(item.titleKey)}</span> : null}
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}

        {/* Game Members — title-scoped, dynamic href baked from current channel */}
        {hasChannel ? (
          <SidebarGroup>
            <SidebarGroupContent>
              <SidebarMenu>
                <SidebarMenuItem>
                  <SidebarMenuButton
                    asChild
                    isActive={isActive(
                      pathname,
                      `/games/${scope.channelId}/members`,
                    )}
                    tooltip={t("sidebar.gameMembers")}
                  >
                    <Link href={`/games/${scope.channelId}/members`}>
                      <Users className="size-4" />
                      {!isCollapsed ? <span>{t("sidebar.gameMembers")}</span> : null}
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ) : null}
      </SidebarContent>

      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
            {/*
              Footer = user menu trigger. Click opens a dropdown with Settings
              + Sign out. We intentionally do NOT bind the whole row's onClick
              to signOut — that's a footgun (users click their name expecting
              profile/settings, accidentally log out). Sign out is also still
              available via the header UserButton; this footer keeps the user
              identity visible at the bottom of the sidebar and gives a quick
              entry to settings without leaving the sidebar.
            */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <SidebarMenuButton
                  size="lg"
                  className="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground"
                >
                  <div className="flex aspect-square size-8 items-center justify-center rounded-lg bg-muted">
                    <UserCircle className="size-4 text-muted-foreground" />
                  </div>
                  {!isCollapsed ? (
                    <>
                      <div className="flex flex-1 flex-col gap-0.5 leading-none text-left">
                        <span className="truncate text-xs font-medium">
                          {user?.fullName || user?.primaryEmailAddress?.emailAddress || t("sidebar.user")}
                        </span>
                        {user?.primaryEmailAddress?.emailAddress && user.fullName ? (
                          <span className="truncate text-xs text-muted-foreground">
                            {user.primaryEmailAddress.emailAddress}
                          </span>
                        ) : null}
                      </div>
                      <ChevronsUpDown className="ml-auto size-4 text-muted-foreground" />
                    </>
                  ) : null}
                </SidebarMenuButton>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="start"
                side="top"
                className="w-56"
              >
                <DropdownMenuItem asChild>
                  <Link href={withScope("/settings")} className="gap-2">
                    <Settings className="size-4" />
                    <span>{t("sidebar.account.settings")}</span>
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onSelect={() => signOut()}
                  className="gap-2 text-destructive focus:text-destructive"
                >
                  <LogOut className="size-4" />
                  <span>{t("sidebar.signOut")}</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  )
}
