import type { LucideIcon } from "lucide-react"
import {
  Home,
  MessageSquare,
  Image,
  Mic,
  Box,
  Key,
  ShieldCheck,
  Bell,
  LineChart,
  Package,
  CircleDollarSign,
  Gift,
  ScrollText,
  BarChart3,
  Coins,
  Workflow,
  Database,
  Gauge,
  FileCode,
  Wallet,
  Building2,
  Settings,
  Users,
} from "lucide-react"

export type DashboardNavItem = {
  href: string
  titleKey: string
  icon: LucideIcon
  /** When true, item is only meaningful within a selected title/channel scope. */
  requiresScope?: boolean
}

export type DashboardNavGroup = {
  /** i18n key for the group label; null = ungrouped (no label rendered). */
  titleKey: string | null
  items: DashboardNavItem[]
  /** When true, hide the entire group unless a title/channel is selected. */
  requiresScope?: boolean
}

/**
 * Sidebar IA. Three logical sections, top to bottom:
 *
 * 1. **Models** (platform-level) — model catalog is a PlayKit-wide resource;
 *    playground is bound to current game's token + budget but lives here for
 *    discoverability. Always visible.
 * 2. **Title-scoped** (current game) — Overview / Observe / Configure /
 *    Monetize / Microbackend / Game members. Only renders when ?channel= is
 *    set (i.e. user has picked a game).
 * 3. **Account-level** — Tokens / SDK / Wallet / Organization / Settings.
 *    Always visible; not tied to a specific game.
 *
 * `/ai`, `/marketplace`, `/support` are removed:
 * - `/ai`     → replaced by 4 capability routes under `/models/*` (PR2 B-段)
 * - `/marketplace` → folded into Models tab of each `/models/[capability]`
 * - `/support` → feature removed (DB schema kept; UI gone in PR3)
 */
export const DASHBOARD_NAV: DashboardNavGroup[] = [
  // ─── Models (platform-level) ───
  {
    titleKey: "sidebar.group.models",
    items: [
      { href: "/models/text", titleKey: "sidebar.models.text", icon: MessageSquare },
      { href: "/models/image", titleKey: "sidebar.models.image", icon: Image },
      { href: "/models/voice", titleKey: "sidebar.models.voice", icon: Mic },
      { href: "/models/3d", titleKey: "sidebar.models.threeD", icon: Box },
    ],
  },

  // ─── Title-scoped (when a game is selected) ───
  {
    titleKey: null,
    requiresScope: true,
    items: [
      { href: "/", titleKey: "sidebar.overview", icon: Home, requiresScope: true },
    ],
  },
  {
    titleKey: "sidebar.group.observe",
    requiresScope: true,
    items: [
      { href: "/observe/activity", titleKey: "sidebar.observe.activity", icon: BarChart3, requiresScope: true },
      { href: "/observe/logs", titleKey: "sidebar.observe.logs", icon: ScrollText, requiresScope: true },
      { href: "/observe/spend", titleKey: "sidebar.observe.spend", icon: Coins, requiresScope: true },
    ],
  },
  {
    titleKey: "sidebar.group.configure",
    requiresScope: true,
    items: [
      { href: "/configure/auth", titleKey: "sidebar.configure.auth", icon: Key, requiresScope: true },
      { href: "/configure/safety", titleKey: "sidebar.configure.safety", icon: ShieldCheck, requiresScope: true },
      { href: "/configure/notifications", titleKey: "sidebar.configure.notifications", icon: Bell, requiresScope: true },
    ],
  },
  {
    titleKey: "sidebar.group.monetize",
    requiresScope: true,
    items: [
      { href: "/monetize/mode", titleKey: "sidebar.monetize.mode", icon: LineChart, requiresScope: true },
      { href: "/monetize/iap", titleKey: "sidebar.monetize.iap", icon: Package, requiresScope: true },
      { href: "/monetize/currency", titleKey: "sidebar.monetize.currency", icon: CircleDollarSign, requiresScope: true },
      { href: "/monetize/incentives", titleKey: "sidebar.monetize.incentives", icon: Gift, requiresScope: true },
    ],
  },
  {
    titleKey: "sidebar.group.microbackend",
    requiresScope: true,
    items: [
      { href: "/dev/workflows", titleKey: "sidebar.dev.workflows", icon: Workflow, requiresScope: true },
      { href: "/dev/storage", titleKey: "sidebar.dev.storage", icon: Database, requiresScope: true },
      { href: "/dev/usage", titleKey: "sidebar.dev.usage", icon: Gauge, requiresScope: true },
    ],
  },
  // PR3 will add `Game Members` under title-scoped (route /games/[gameId]/members)

  // ─── Account-level (always visible) ───
  {
    titleKey: "sidebar.group.account",
    items: [
      { href: "/tokens", titleKey: "sidebar.tokens", icon: Key },
      { href: "/sdk", titleKey: "sidebar.sdk", icon: FileCode },
      { href: "/wallet", titleKey: "sidebar.account.wallet", icon: Wallet },
      { href: "/org", titleKey: "sidebar.account.org", icon: Building2 },
      { href: "/settings", titleKey: "sidebar.account.settings", icon: Settings },
    ],
  },
]

// Re-export for convenience.
export { Users }
