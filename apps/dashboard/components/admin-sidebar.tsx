"use client"

import * as React from "react"
import Link from "next/link"
import Image from "next/image"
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
  const { user } = useUser()
  const { signOut } = useClerk()
  const { state, isMobile } = useSidebar()
  const isCollapsed = state === "collapsed"
  const [showUserProfile, setShowUserProfile] = React.useState(false)

  // 管理功能导航
  const adminNavigation = [
    {
      id: "overview",
      title: "管理概览",
      icon: LayoutDashboard,
      description: "系统统计和概览",
    },
    {
      id: "games",
      title: "游戏管理",
      icon: Gamepad2,
      description: "查看和管理所有游戏",
    },
    {
      id: "logs",
      title: "系统日志",
      icon: Activity,
      description: "查看系统日志",
    },
    {
      id: "activity",
      title: "活动运营",
      icon: Gift,
      description: "Gift Code 和活动管理",
    },
    {
      id: "models",
      title: "平台模型",
      icon: Bot,
      description: "AI 模型分发管理",
    },
    {
      id: "default-models",
      title: "默认模型",
      icon: Sparkles,
      description: "管理SDK虚拟模型名称映射",
    },
    {
      id: "sdk-versions",
      title: "SDK 版本",
      icon: Package,
      description: "SDK 版本和发布通道管理",
    },
  ]

  // 高级管理功能（仅 administrator 及以上）
  const advancedNavigation = ['administrator', 'super_admin', 'creator'].includes(userRole) ? [
    {
      id: "keys",
      title: "密钥库",
      icon: Key,
      description: "API 密钥管理",
    },
    {
      id: "users",
      title: "用户管理",
      icon: Users,
      description: "用户和权限管理",
    },
    {
      id: "invitations",
      title: "邀请管理",
      icon: UserPlus,
      description: "邀请码系统",
    },
    {
      id: "tickets",
      title: "工单管理",
      icon: MessageSquare,
      description: "支持工单系统",
    },
    {
      id: "reroutes",
      title: "模型重路由",
      icon: ArrowRightLeft,
      description: "模型 fallback 配置",
    },
    {
      id: "failover",
      title: "熔断与降级",
      icon: Zap,
      description: "Circuit Breaker 和 Global Last Resort",
    },
    {
      id: "notifications",
      title: "系统通知",
      icon: Bell,
      description: "全局通知管理",
    },
    // 仅 super_admin 和 creator 可见
    ...(['super_admin', 'creator'].includes(userRole) ? [
      {
        id: "wallet-migration",
        title: "钱包迁移",
        icon: Wallet,
        description: "统一钱包迁移工具",
      },
      {
        id: "price-migration",
        title: "价格迁移",
        icon: DollarSign,
        description: "CNY to USD 价格迁移",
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
                      <span className="font-semibold">管理控制台</span>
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
            <SidebarGroupLabel>核心功能</SidebarGroupLabel>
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
              <SidebarGroupLabel>高级管理</SidebarGroupLabel>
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
            <SidebarGroupLabel>快速链接</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                <SidebarMenuItem>
                  <SidebarMenuButton asChild tooltip="返回开发者控制台">
                    <Link href="/">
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
          {/* 角色标识 */}
          {!isCollapsed && (
            <div className="px-2 py-2">
              <div className="rounded-lg bg-red-50 dark:bg-red-950 p-3 border border-red-200 dark:border-red-800">
                <div className="flex items-center gap-2">
                  <Shield className="size-4 text-red-600 dark:text-red-400" />
                  <div className="flex-1">
                    <p className="text-xs font-medium text-red-900 dark:text-red-100">
                      你的权限
                    </p>
                    <p className="text-xs text-red-700 dark:text-red-300">
                      {userRole === 'super_admin' ? '超级管理员' :
                       userRole === 'administrator' ? '管理员' :
                       userRole === 'creator' ? '创建者' : '维护者'}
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
                    账户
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
                    退出登录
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
