import {
  Activity,
  ArrowRightLeft,
  Bell,
  Bot,
  Building2,
  Gamepad2,
  Gift,
  Key,
  KeyRound,
  LayoutDashboard,
  MessageSquare,
  Package,
  Sparkles,
  Users,
  Zap,
  type LucideIcon,
} from "lucide-react"
import type { UserRole } from "@playkit/auth/client"

export type NavItem = {
  href: string
  title: string
  icon: LucideIcon
  description: string
}

export const CORE_NAV: NavItem[] = [
  { href: "/", title: "管理概览", icon: LayoutDashboard, description: "系统统计和概览" },
  { href: "/games", title: "游戏管理", icon: Gamepad2, description: "查看和管理所有游戏" },
  { href: "/logs", title: "系统日志", icon: Activity, description: "查看系统日志" },
  { href: "/activity", title: "活动运营", icon: Gift, description: "礼品码和活动管理" },
  { href: "/models", title: "平台模型", icon: Bot, description: "AI 模型分发管理" },
  { href: "/default-models", title: "默认模型", icon: Sparkles, description: "SDK 虚拟模型名称映射" },
  { href: "/sdk-versions", title: "SDK 版本", icon: Package, description: "SDK 版本和发布通道管理" },
]

export const ADVANCED_NAV: NavItem[] = [
  { href: "/keys", title: "密钥库", icon: Key, description: "API 密钥管理" },
  { href: "/users", title: "用户管理", icon: Users, description: "用户和权限管理" },
  { href: "/organizations", title: "组织管理", icon: Building2, description: "组织、钱包和透支额度" },
  { href: "/tickets", title: "工单管理", icon: MessageSquare, description: "支持工单系统" },
  { href: "/reroutes", title: "模型重路由", icon: ArrowRightLeft, description: "模型 fallback 配置" },
  { href: "/failover", title: "熔断与降级", icon: Zap, description: "熔断与全局兜底" },
  { href: "/notifications", title: "系统通知", icon: Bell, description: "全局通知管理" },
  { href: "/registered-clients", title: "注册客户端", icon: KeyRound, description: "API 客户端和 auto-consent" },
]

export const ADVANCED_ROLES: UserRole[] = ["administrator", "super_admin", "creator"]

/**
 * Segment-to-title map derived from nav config, used by breadcrumbs / header.
 * The key is the first path segment (e.g. "games"), value is the Chinese title.
 */
export const TITLE_MAP: Record<string, string> = Object.fromEntries(
  [...CORE_NAV, ...ADVANCED_NAV].map((item) => {
    const segment = item.href === "/" ? "" : item.href.slice(1) // strip leading "/"
    return [segment, item.title]
  }),
)
