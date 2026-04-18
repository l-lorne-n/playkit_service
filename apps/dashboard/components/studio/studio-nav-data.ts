import {
  Activity,
  Bell,
  Building2,
  ChartCandlestick,
  Code2,
  Gift,
  Home,
  KeyRound,
  LifeBuoy,
  PackageOpen,
  ScrollText,
  Settings,
  Shield,
  Sparkles,
  Wallet,
  type LucideIcon,
} from "lucide-react"

export type StudioNavItem = {
  href: string
  titleKey: string
  icon: LucideIcon
  /** 是否只在选中 Project / Build 时激活 */
  requiresScope?: boolean
}

export type StudioNavGroup = {
  titleKey: string | null
  items: StudioNavItem[]
}

/**
 * 任务驱动的新 sidebar 结构。
 * 顶层 = Project/Build 作用域的主任务；底部 = 账户域（跨 Project）。
 */
export const STUDIO_NAV: StudioNavGroup[] = [
  {
    titleKey: null,
    items: [
      { href: "/", titleKey: "sidebar.overview", icon: Home },
      { href: "/ai", titleKey: "sidebar.aiStudio", icon: Sparkles, requiresScope: true },
    ],
  },
  {
    titleKey: "sidebar.group.configure",
    items: [
      { href: "/configure/auth", titleKey: "sidebar.configure.auth", icon: KeyRound, requiresScope: true },
      { href: "/configure/safety", titleKey: "sidebar.configure.safety", icon: Shield, requiresScope: true },
      { href: "/configure/notifications", titleKey: "sidebar.configure.notifications", icon: Bell, requiresScope: true },
    ],
  },
  {
    titleKey: "sidebar.group.monetize",
    items: [
      { href: "/monetize/mode", titleKey: "sidebar.monetize.mode", icon: ChartCandlestick, requiresScope: true },
      { href: "/monetize/iap", titleKey: "sidebar.monetize.iap", icon: PackageOpen, requiresScope: true },
      { href: "/monetize/currency", titleKey: "sidebar.monetize.currency", icon: ScrollText, requiresScope: true },
      { href: "/monetize/gifts", titleKey: "sidebar.monetize.gifts", icon: Gift, requiresScope: true },
    ],
  },
  {
    titleKey: "sidebar.group.observe",
    items: [
      { href: "/observe/logs", titleKey: "sidebar.observe.logs", icon: ScrollText, requiresScope: true },
      { href: "/observe/activity", titleKey: "sidebar.observe.activity", icon: Activity, requiresScope: true },
      { href: "/observe/spend", titleKey: "sidebar.observe.spend", icon: ChartCandlestick, requiresScope: true },
    ],
  },
  {
    titleKey: null,
    items: [
      { href: "/sdk", titleKey: "sidebar.sdk", icon: Code2 },
      { href: "/support", titleKey: "sidebar.support", icon: LifeBuoy },
    ],
  },
  {
    titleKey: "sidebar.group.account",
    items: [
      { href: "/wallet", titleKey: "sidebar.account.wallet", icon: Wallet },
      { href: "/org", titleKey: "sidebar.account.org", icon: Building2 },
      { href: "/settings", titleKey: "sidebar.account.settings", icon: Settings },
    ],
  },
]
