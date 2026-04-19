"use client"

import * as React from "react"
import Link from "next/link"
import { usePathname, useSearchParams } from "next/navigation"
import { useTranslations } from "next-intl"
import { useUser, useClerk } from "@clerk/nextjs"
import {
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
import { LogOut, UserCircle } from "lucide-react"
import { PxGamepad } from "@/components/icons/pixel-icons"
import { DASHBOARD_NAV } from "./dashboard-nav-data"
import { buildScopeUrl, parseScope } from "@/lib/dashboard/scope"

function isActive(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/"
  return pathname === href || pathname.startsWith(`${href}/`)
}

/**
 * 任务驱动的新 dashboard sidebar。
 * - 按 Configure / Monetize / Observe / Account 分组
 * - Cmd+K 在 header 触发
 * - Title / Channel 切换器在 header
 */
export function DashboardSidebar() {
  const { user } = useUser()
  const { signOut } = useClerk()
  const { state } = useSidebar()
  const pathname = usePathname() ?? "/"
  const searchParams = useSearchParams()
  const t = useTranslations("dashboard.shell")
  const isCollapsed = state === "collapsed"

  // Carry `?title=&channel=` across every nav click so settings pages keep
  // their scope when jumping between Configure / Monetize / Observe / …
  const scope = React.useMemo(
    () => parseScope(searchParams ?? new URLSearchParams()),
    [searchParams],
  )
  const withScope = React.useCallback(
    (href: string) => buildScopeUrl(href, scope),
    [scope],
  )

  return (
    <Sidebar collapsible="icon" variant="inset">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" asChild>
              <Link href={withScope("/")}>
                <div className="flex aspect-square size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                  <PxGamepad className="size-4" />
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
        {DASHBOARD_NAV.map((group, idx) => (
          <SidebarGroup key={group.titleKey ?? `group-${idx}`}>
            {group.titleKey && !isCollapsed ? (
              <SidebarGroupLabel>{t(group.titleKey)}</SidebarGroupLabel>
            ) : null}
            <SidebarGroupContent>
              <SidebarMenu>
                {group.items.map((item) => (
                  <SidebarMenuItem key={`${group.titleKey}-${item.href}-${item.titleKey}`}>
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
      </SidebarContent>

      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" onClick={() => signOut()}>
              <div className="flex aspect-square size-8 items-center justify-center rounded-lg bg-muted">
                <UserCircle className="size-4 text-muted-foreground" />
              </div>
              {!isCollapsed ? (
                <div className="flex flex-1 flex-col gap-0.5 leading-none text-left">
                  <span className="truncate text-xs font-medium">
                    {user?.fullName || user?.primaryEmailAddress?.emailAddress || t("sidebar.user")}
                  </span>
                  <span className="truncate text-xs text-muted-foreground">
                    {t("sidebar.signOut")}
                  </span>
                </div>
              ) : null}
              {!isCollapsed ? <LogOut className="ml-auto size-4 text-muted-foreground" /> : null}
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  )
}
