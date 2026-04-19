import { type SVGProps } from "react"
import {
  PxHome,
  PxSparkles,
  PxKey,
  PxShield,
  PxBell,
  PxChart,
  PxPackage,
  PxScroll,
  PxGift,
  PxActivity,
  PxCode,
  PxLifebuoy,
  PxWallet,
  PxBuilding,
  PxSettings,
  PxWorkflow,
  PxDatabase,
  PxGauge,
} from "@/components/icons/pixel-icons"
import { PxStore } from "@/components/icons/pixel-icons"

type PixelIcon = (props: SVGProps<SVGSVGElement> & { className?: string }) => React.JSX.Element

export type DashboardNavItem = {
  href: string
  titleKey: string
  icon: PixelIcon
  requiresScope?: boolean
}

export type DashboardNavGroup = {
  titleKey: string | null
  items: DashboardNavItem[]
}

export const DASHBOARD_NAV: DashboardNavGroup[] = [
  {
    titleKey: null,
    items: [
      { href: "/", titleKey: "sidebar.overview", icon: PxHome },
      { href: "/ai", titleKey: "sidebar.aiStudio", icon: PxSparkles, requiresScope: true },
      { href: "/marketplace", titleKey: "sidebar.marketplace", icon: PxStore, requiresScope: true },
    ],
  },
  {
    titleKey: "sidebar.group.configure",
    items: [
      { href: "/configure/auth", titleKey: "sidebar.configure.auth", icon: PxKey, requiresScope: true },
      { href: "/configure/safety", titleKey: "sidebar.configure.safety", icon: PxShield, requiresScope: true },
      { href: "/configure/notifications", titleKey: "sidebar.configure.notifications", icon: PxBell, requiresScope: true },
    ],
  },
  {
    titleKey: "sidebar.group.monetize",
    items: [
      { href: "/monetize/mode", titleKey: "sidebar.monetize.mode", icon: PxChart, requiresScope: true },
      { href: "/monetize/iap", titleKey: "sidebar.monetize.iap", icon: PxPackage, requiresScope: true },
      { href: "/monetize/currency", titleKey: "sidebar.monetize.currency", icon: PxScroll, requiresScope: true },
      { href: "/monetize/incentives", titleKey: "sidebar.monetize.incentives", icon: PxGift, requiresScope: true },
    ],
  },
  {
    titleKey: "sidebar.group.observe",
    items: [
      { href: "/observe/logs", titleKey: "sidebar.observe.logs", icon: PxScroll, requiresScope: true },
      { href: "/observe/activity", titleKey: "sidebar.observe.activity", icon: PxActivity, requiresScope: true },
      { href: "/observe/spend", titleKey: "sidebar.observe.spend", icon: PxChart, requiresScope: true },
    ],
  },
  {
    titleKey: "sidebar.group.dev",
    items: [
      { href: "/dev/workflows", titleKey: "sidebar.dev.workflows", icon: PxWorkflow, requiresScope: true },
      { href: "/dev/storage", titleKey: "sidebar.dev.storage", icon: PxDatabase, requiresScope: true },
      { href: "/dev/usage", titleKey: "sidebar.dev.usage", icon: PxGauge, requiresScope: true },
    ],
  },
  {
    titleKey: null,
    items: [
      { href: "/sdk", titleKey: "sidebar.sdk", icon: PxCode },
      { href: "/support", titleKey: "sidebar.support", icon: PxLifebuoy },
    ],
  },
  {
    titleKey: "sidebar.group.account",
    items: [
      { href: "/wallet", titleKey: "sidebar.account.wallet", icon: PxWallet },
      { href: "/org", titleKey: "sidebar.account.org", icon: PxBuilding },
      { href: "/settings", titleKey: "sidebar.account.settings", icon: PxSettings },
    ],
  },
]
