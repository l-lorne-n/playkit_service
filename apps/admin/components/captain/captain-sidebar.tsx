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
import {
  Activity,
  ArrowRightLeft,
  Bell,
  Bot,
  Building2,
  ChevronsUpDown,
  Gamepad2,
  Gift,
  Key,
  KeyRound,
  LayoutDashboard,
  LogOut,
  MessageSquare,
  Package,
  Shield,
  Sparkles,
  UserCircle,
  Users,
  Zap,
  type LucideIcon,
} from "lucide-react"

type NavItem = {
  href: string
  title: string
  icon: LucideIcon
  description: string
}

const CORE_NAV: NavItem[] = [
  { href: "/", title: "管理概览", icon: LayoutDashboard, description: "系统统计和概览" },
  { href: "/games", title: "游戏管理", icon: Gamepad2, description: "查看和管理所有游戏" },
  { href: "/logs", title: "系统日志", icon: Activity, description: "查看系统日志" },
  { href: "/activity", title: "活动运营", icon: Gift, description: "礼品码和活动管理" },
  { href: "/models", title: "平台模型", icon: Bot, description: "AI 模型分发管理" },
  { href: "/default-models", title: "默认模型", icon: Sparkles, description: "SDK 虚拟模型名称映射" },
  { href: "/sdk-versions", title: "SDK 版本", icon: Package, description: "SDK 版本和发布通道管理" },
]

const ADVANCED_NAV: NavItem[] = [
  { href: "/keys", title: "密钥库", icon: Key, description: "API 密钥管理" },
  { href: "/users", title: "用户管理", icon: Users, description: "用户和权限管理" },
  { href: "/organizations", title: "组织管理", icon: Building2, description: "组织、钱包和透支额度" },
  { href: "/tickets", title: "工单管理", icon: MessageSquare, description: "支持工单系统" },
  { href: "/reroutes", title: "模型重路由", icon: ArrowRightLeft, description: "模型 fallback 配置" },
  { href: "/failover", title: "熔断与降级", icon: Zap, description: "熔断与全局兜底" },
  { href: "/notifications", title: "系统通知", icon: Bell, description: "全局通知管理" },
  { href: "/registered-clients", title: "注册客户端", icon: KeyRound, description: "API 客户端和 auto-consent" },
]

const ADVANCED_ROLES: UserRole[] = ["administrator", "super_admin", "creator"]

function isActive(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/"
  return pathname === href || pathname.startsWith(`${href}/`)
}

export function CaptainSidebar({ userRole }: { userRole: UserRole }) {
  const { user } = useUser()
  const { signOut } = useClerk()
  const { state, isMobile } = useSidebar()
  const pathname = usePathname() || "/"
  const isCollapsed = state === "collapsed"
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
                  {!isCollapsed && (
                    <div className="flex flex-1 flex-col gap-0.5 leading-none text-left">
                      <span className="font-semibold">管理控制台</span>
                      <span className="text-xs text-muted-foreground">Playkit</span>
                    </div>
                  )}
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
                        {!isCollapsed && <span>{item.title}</span>}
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
                          {!isCollapsed && <span>{item.title}</span>}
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
                    <Link href="/dashboard">
                      <LayoutDashboard className="size-4" />
                      {!isCollapsed && <span>开发者控制台</span>}
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        </SidebarContent>

        <SidebarFooter>
          {!isCollapsed && (
            <div className="px-2 py-2">
              <div className="rounded-lg border border-red-200 bg-red-50 p-3 dark:border-red-800 dark:bg-red-950">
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
            </div>
          )}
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
                    {!isCollapsed && (
                      <>
                        <div className="flex flex-1 flex-col items-start text-left text-xs">
                          <span className="truncate font-medium">
                            {user?.fullName || "管理员"}
                          </span>
                          <span className="truncate text-muted-foreground">
                            {user?.primaryEmailAddress?.emailAddress}
                          </span>
                        </div>
                        <ChevronsUpDown className="ml-auto size-4" />
                      </>
                    )}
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
                  <DropdownMenuItem onSelect={() => signOut()}>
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
