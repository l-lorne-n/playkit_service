"use client"

import * as React from "react"
import Link from "next/link"
import Image from "next/image"
import { usePathname } from "next/navigation"
import { useUser, useClerk, UserProfile } from "@clerk/nextjs"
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
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  Dialog,
  DialogContent,
  Badge,
  cn,
} from "@playkit/ui"
import type { UserRole } from "@playkit/auth/client"
import { dashboardUrl } from "@/lib/dashboard-url"
import {
  ChevronsUpDown,
  LayoutDashboard,
  LogOut,
  Shield,
  UserCircle,
} from "lucide-react"
import { CORE_NAV, ADVANCED_NAV, ADVANCED_ROLES } from "@/lib/nav-config"

function isActive(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/"
  return pathname === href || pathname.startsWith(`${href}/`)
}

export function CaptainSidebar({ userRole }: { userRole: UserRole }) {
  const { user } = useUser()
  const { signOut } = useClerk()
  const { isMobile } = useSidebar()
  const pathname = usePathname() || "/"
  const [showProfile, setShowProfile] = React.useState(false)
  const showAdvanced = ADVANCED_ROLES.includes(userRole)

  return (
    <>
      <Sidebar collapsible="icon" variant="inset">
        <SidebarHeader>
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton size="lg" asChild>
                <Link href="/">
                  <div className="flex aspect-square size-8 items-center justify-center rounded-lg bg-red-600 text-white">
                    <Shield className="size-4" />
                  </div>
                  <div className="flex flex-1 flex-col gap-0.5 leading-none text-left group-data-[collapsible=icon]:hidden">
                    <span className="font-semibold">管理控制台</span>
                    <span className="text-xs text-muted-foreground">Playkit</span>
                  </div>
                </Link>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarHeader>

        <SidebarContent>
          <SidebarGroup>
            <SidebarGroupLabel>核心功能</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {CORE_NAV.map((item) => (
                  <SidebarMenuItem key={item.href}>
                    <SidebarMenuButton
                      asChild
                      isActive={isActive(pathname, item.href)}
                      tooltip={item.description}
                    >
                      <Link href={item.href}>
                        <item.icon className="size-4" />
                        <span>{item.title}</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>

          {showAdvanced && (
            <SidebarGroup>
              <SidebarGroupLabel>高级管理</SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu>
                  {ADVANCED_NAV.map((item) => (
                    <SidebarMenuItem key={item.href}>
                      <SidebarMenuButton
                        asChild
                        isActive={isActive(pathname, item.href)}
                        tooltip={item.description}
                      >
                        <Link href={item.href}>
                          <item.icon className="size-4" />
                          <span>{item.title}</span>
                        </Link>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  ))}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          )}

          <SidebarGroup>
            <SidebarGroupLabel>快速链接</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                <SidebarMenuItem>
                  <SidebarMenuButton asChild tooltip="返回开发者控制台">
                    <Link href={dashboardUrl()}>
                      <LayoutDashboard className="size-4" />
                      <span>开发者控制台</span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        </SidebarContent>

        <SidebarFooter>
          <div className="px-2 py-2">
            {/* 展开态：完整提示 */}
            <div className="rounded-lg border border-red-200 bg-red-50 p-3 dark:border-red-800 dark:bg-red-950 group-data-[collapsible=icon]:hidden">
              <div className="flex items-center gap-2">
                <Shield className="h-4 w-4 text-red-600" />
                <span className="text-xs font-medium text-red-800 dark:text-red-200">
                  管理员权限
                </span>
              </div>
              <Badge variant="destructive" className="mt-2 text-[10px] uppercase">
                {userRole}
              </Badge>
            </div>
            {/* 折叠态：仅展示红色 Shield 图标作为视觉提醒 */}
            <div
              className="hidden items-center justify-center rounded-lg border border-red-200 bg-red-50 p-2 dark:border-red-800 dark:bg-red-950 group-data-[collapsible=icon]:flex"
              title={`管理员权限 · ${userRole}`}
            >
              <Shield className="h-4 w-4 text-red-600" />
            </div>
          </div>
          <SidebarMenu>
            <SidebarMenuItem>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <SidebarMenuButton
                    size="lg"
                    className="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground"
                  >
                    <div className="flex aspect-square size-8 items-center justify-center overflow-hidden rounded-lg bg-muted">
                      {user?.imageUrl ? (
                        <Image
                          src={user.imageUrl}
                          alt={user.fullName || "用户"}
                          width={32}
                          height={32}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <UserCircle className="size-5 text-muted-foreground" />
                      )}
                    </div>
                    <div className="flex flex-1 flex-col items-start text-left text-xs group-data-[collapsible=icon]:hidden">
                      <span className="truncate font-medium">
                        {user?.fullName || "管理员"}
                      </span>
                      <span className="truncate text-muted-foreground">
                        {user?.primaryEmailAddress?.emailAddress}
                      </span>
                    </div>
                    <ChevronsUpDown className="ml-auto size-4 group-data-[collapsible=icon]:hidden" />
                  </SidebarMenuButton>
                </DropdownMenuTrigger>
                <DropdownMenuContent
                  className={cn("w-56")}
                  side={isMobile ? "bottom" : "right"}
                  align="end"
                >
                  <DropdownMenuLabel>我的账户</DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onSelect={() => setShowProfile(true)}>
                    <UserCircle className="mr-2 size-4" />
                    账户设置
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onSelect={() =>
                      signOut({
                        redirectUrl:
                          process.env.NEXT_PUBLIC_APP_URL ||
                          "https://playkit.ai",
                      })
                    }
                  >
                    <LogOut className="mr-2 size-4" />
                    退出登录
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarFooter>
      </Sidebar>

      <Dialog open={showProfile} onOpenChange={setShowProfile}>
        <DialogContent className="max-w-4xl p-0">
          <UserProfile />
        </DialogContent>
      </Dialog>
    </>
  )
}
