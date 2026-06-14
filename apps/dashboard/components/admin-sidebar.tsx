"use client"

import * as React from "react"
import Link from "next/link"
import Image from "next/image"
import { useTranslations } from "next-intl"
import { useUser, useClerk } from "@clerk/nextjs"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarGroupContent,
  useSidebar,
} from "@playkit/ui/sidebar"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@playkit/ui/dropdown-menu"
import { Dialog, DialogContent } from "@playkit/ui/dialog"
import { UserProfile } from "@clerk/nextjs"
import { Badge } from "@playkit/ui/badge"
import { cn } from "@/lib/utils"
import type { UserRole } from "@/lib/auth-client"
import {
  Shield,
  LayoutDashboard,
  Gamepad2,
  Activity,
  Gift,
  Bot,
  Key,
  Users,
  UserPlus,
  MessageSquare,
  ArrowRightLeft,
  Bell,
  UserCircle,
  LogOut,
  ChevronsUpDown,
  Sparkles,
  Package,
  Wallet,
  DollarSign,
  Layers,
  Zap,
} from "lucide-react"

interface AdminSidebarProps {
  activeView?: string
  onViewChange?: (view: string) => void
  userRole: UserRole
}

export function AdminSidebar({ activeView = 'overview', onViewChange, userRole }: AdminSidebarProps) {
  const t = useTranslations("dashboard.shell.adminSidebar")
  const { user } = useUser()
  const { signOut } = useClerk()
  const { state, isMobile } = useSidebar()
  const isCollapsed = state === "collapsed"
  const [showUserProfile, setShowUserProfile] = React.useState(false)

  // 管理功能导航
  const adminNavigation = [
    {
      id: "overview",
      title: t("navOverviewTitle"),
      icon: LayoutDashboard,
      description: t("navOverviewDescription"),
    },
    {
      id: "games",
      title: t("navGamesTitle"),
      icon: Gamepad2,
      description: t("navGamesDescription"),
    },
    {
      id: "logs",
      title: t("navLogsTitle"),
      icon: Activity,
      description: t("navLogsDescription"),
    },
    {
      id: "activity",
      title: t("navActivityTitle"),
      icon: Gift,
      description: t("navActivityDescription"),
    },
    {
      id: "models",
      title: t("navModelsTitle"),
      icon: Bot,
      description: t("navModelsDescription"),
    },
    {
      id: "default-models",
      title: t("navDefaultModelsTitle"),
      icon: Sparkles,
      description: t("navDefaultModelsDescription"),
    },
    {
      id: "sdk-versions",
      title: t("navSdkVersionsTitle"),
      icon: Package,
      description: t("navSdkVersionsDescription"),
    },
  ]

  // 高级管理功能（仅 administrator 及以上）
  const advancedNavigation = ['administrator', 'super_admin', 'creator'].includes(userRole) ? [
    {
      id: "keys",
      title: t("navKeysTitle"),
      icon: Key,
      description: t("navKeysDescription"),
    },
    {
      id: "users",
      title: t("navUsersTitle"),
      icon: Users,
      description: t("navUsersDescription"),
    },
    {
      id: "invitations",
      title: t("navInvitationsTitle"),
      icon: UserPlus,
      description: t("navInvitationsDescription"),
    },
    {
      id: "tickets",
      title: t("navTicketsTitle"),
      icon: MessageSquare,
      description: t("navTicketsDescription"),
    },
    {
      id: "reroutes",
      title: t("navReroutesTitle"),
      icon: ArrowRightLeft,
      description: t("navReroutesDescription"),
    },
    {
      id: "failover",
      title: t("navFailoverTitle"),
      icon: Zap,
      description: t("navFailoverDescription"),
    },
    {
      id: "notifications",
      title: t("navNotificationsTitle"),
      icon: Bell,
      description: t("navNotificationsDescription"),
    },
    // 仅 super_admin 和 creator 可见
    ...(['super_admin', 'creator'].includes(userRole) ? [
      {
        id: "wallet-migration",
        title: t("navWalletMigrationTitle"),
        icon: Wallet,
        description: t("navWalletMigrationDescription"),
      },
      {
        id: "price-migration",
        title: t("navPriceMigrationTitle"),
        icon: DollarSign,
        description: t("navPriceMigrationDescription"),
      }
    ] : []),
  ] : []

  return (
    <>
      <Sidebar collapsible="icon" variant="inset">
        <SidebarHeader>
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton size="lg" asChild>
                <Link href="/new/admin">
                  <div className="flex aspect-square size-8 items-center justify-center rounded-lg bg-red-600 text-white">
                    <Shield className="size-4" />
                  </div>
                  {!isCollapsed && (
                    <div className="flex flex-1 flex-col gap-0.5 leading-none text-left">
                      <span className="font-semibold">{t("brandTitle")}</span>
                      <span className="text-xs text-muted-foreground">
                        Playkit
                      </span>
                    </div>
                  )}
                </Link>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarHeader>

        <SidebarContent>
          {/* 基础管理功能 */}
          <SidebarGroup>
            <SidebarGroupLabel>{t("groupCore")}</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {adminNavigation.map((item) => (
                  <SidebarMenuItem key={item.id}>
                    <SidebarMenuButton
                      onClick={() => onViewChange?.(item.id)}
                      isActive={activeView === item.id}
                      tooltip={item.description}
                    >
                      <item.icon className="size-4" />
                      {!isCollapsed && <span>{item.title}</span>}
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>

          {/* 高级管理功能 */}
          {advancedNavigation.length > 0 && (
            <SidebarGroup>
              <SidebarGroupLabel>{t("groupAdvanced")}</SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu>
                  {advancedNavigation.map((item) => (
                    <SidebarMenuItem key={item.id}>
                      <SidebarMenuButton
                        onClick={() => onViewChange?.(item.id)}
                        isActive={activeView === item.id}
                        tooltip={item.description}
                      >
                        <item.icon className="size-4" />
                        {!isCollapsed && <span>{item.title}</span>}
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  ))}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          )}

          {/* 快速链接 */}
          <SidebarGroup>
            <SidebarGroupLabel>{t("groupQuickLinks")}</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                <SidebarMenuItem>
                  <SidebarMenuButton asChild tooltip={t("backToDeveloperConsole")}>
                    <Link href="/">
                      <LayoutDashboard className="size-4" />
                      {!isCollapsed && <span>{t("developerConsole")}</span>}
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        </SidebarContent>

        <SidebarFooter>
          {/* 角色标识 */}
          {!isCollapsed && (
            <div className="px-2 py-2">
              <div className="rounded-lg bg-red-50 dark:bg-red-950 p-3 border border-red-200 dark:border-red-800">
                <div className="flex items-center gap-2">
                  <Shield className="size-4 text-red-600 dark:text-red-400" />
                  <div className="flex-1">
                    <p className="text-xs font-medium text-red-900 dark:text-red-100">
                      {t("yourRole")}
                    </p>
                    <p className="text-xs text-red-700 dark:text-red-300">
                      {userRole === 'super_admin' ? t("roleSuperAdmin") :
                       userRole === 'administrator' ? t("roleAdministrator") :
                       userRole === 'creator' ? t("roleCreator") : t("roleMaintainer")}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* 用户菜单 */}
          <SidebarMenu>
            <SidebarMenuItem>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <SidebarMenuButton
                    size="lg"
                    className="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground"
                  >
                    {user?.imageUrl ? (
                      <img
                        src={user.imageUrl}
                        alt={user.firstName || "User"}
                        className="size-8 rounded-full"
                      />
                    ) : (
                      <div className="flex size-8 items-center justify-center rounded-full bg-gray-200">
                        <span className="text-sm font-medium">
                          {user?.firstName?.charAt(0) || "U"}
                        </span>
                      </div>
                    )}
                    {!isCollapsed && (
                      <div className="flex flex-col gap-0.5 leading-none flex-1 min-w-0">
                        <span className="font-semibold truncate">
                          {user?.firstName || "User"}
                        </span>
                        <span className="text-xs text-muted-foreground truncate">
                          {user?.primaryEmailAddress?.emailAddress}
                        </span>
                      </div>
                    )}
                    {!isCollapsed && <ChevronsUpDown className="ml-auto size-4" />}
                  </SidebarMenuButton>
                </DropdownMenuTrigger>
                <DropdownMenuContent
                  className="w-[--radix-dropdown-menu-trigger-width] min-w-56"
                  side={isMobile ? "bottom" : "right"}
                  align="end"
                  sideOffset={4}
                >
                  <DropdownMenuLabel className="p-0 font-normal">
                    <div className="flex items-center gap-2 px-1 py-1.5 text-left text-sm">
                      {user?.imageUrl ? (
                        <img
                          src={user.imageUrl}
                          alt={user.firstName || "User"}
                          className="size-8 rounded-full"
                        />
                      ) : (
                        <div className="flex size-8 items-center justify-center rounded-full bg-gray-200">
                          <span className="text-sm font-medium">
                            {user?.firstName?.charAt(0) || "U"}
                          </span>
                        </div>
                      )}
                      <div className="grid flex-1 text-left text-sm leading-tight">
                        <span className="truncate font-semibold">
                          {user?.firstName || "User"}
                        </span>
                        <span className="truncate text-xs text-muted-foreground">
                          {user?.primaryEmailAddress?.emailAddress}
                        </span>
                      </div>
                    </div>
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={() => setShowUserProfile(true)}>
                    <UserCircle className="size-4 mr-2" />
                    {t("account")}
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onClick={() =>
                      signOut({
                        redirectUrl:
                          process.env.NEXT_PUBLIC_HOMEPAGE_URL ||
                          "https://playkit.ai",
                      })
                    }
                  >
                    <LogOut className="size-4 mr-2" />
                    {t("signOut")}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarFooter>
      </Sidebar>

      {/* UserProfile Dialog */}
      <Dialog open={showUserProfile} onOpenChange={setShowUserProfile}>
        <DialogContent className="max-w-4xl p-0 bg-transparent border-0">
          <UserProfile />
        </DialogContent>
      </Dialog>
    </>
  )
}
