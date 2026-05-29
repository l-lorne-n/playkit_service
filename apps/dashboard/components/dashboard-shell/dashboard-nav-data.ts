import type { LucideIcon } from "lucide-react"
import {
  Home,
  MessageSquare,
  Image,
  Mic,
  Box,
  Boxes,
  FlaskConical,
  Sparkles,
  AudioWaveform,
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
  /** When true, item is shown but not interactive (coming-soon features). */
  disabled?: boolean
}

export type DashboardNavGroup = {
  /** i18n key for the group label; null = ungrouped (no label rendered). */
  titleKey: string | null
  /**
   * Optional explicit icon for the group's drill-down cover button. When
   * omitted the cover falls back to `items[0].icon`. Provide this whenever
   * the items inside the group share generic icons (e.g. List / Playground)
   * and the cover should carry the group's identity instead.
   */
  icon?: LucideIcon
  items: DashboardNavItem[]
  /** When true, hide the entire group unless a title/channel is selected. */
  requiresScope?: boolean
}

/**
 * Sidebar IA.
 *
 * **Models — 4 capability groups, each its own drill-down**:
 *   text / image / voice / 3d
 * Each capability sub-level has two leaves: `Models list` + `Playground`,
 * URL-synced via `?tab=models|playground` against the existing capability
 * route (`/models/[capability]/page.tsx`). Drill cover icons mirror Portal
 * (MessageSquare/Image/Mic/Box).
 *
 * **Title-scoped** (current game) — Overview / Observe / Configure /
 * Monetize / Microbackend / Game members. Only renders when ?channel= is
 * set.
 *
 * **Account-level** — Tokens / SDK / Wallet / Org / Settings. Always
 * visible, flat (no drill — these are top-level shortcuts).
 *
 * `/ai`, `/marketplace`, `/support` are removed.
 */
export const DASHBOARD_NAV: DashboardNavGroup[] = [
  // ─── Models — 4 capability groups (each drills to List + Playground) ───
  {
    titleKey: "sidebar.models.text",
    icon: MessageSquare,
    items: [
      { href: "/models/text?tab=models", titleKey: "models.tab.models", icon: Boxes },
      { href: "/models/text?tab=playground", titleKey: "models.tab.playground", icon: FlaskConical },
      { href: "/models/text?tab=presets", titleKey: "models.tab.presetsText", icon: Sparkles, disabled: true },
    ],
  },
  {
    titleKey: "sidebar.models.image",
    icon: Image,
    items: [
      { href: "/models/image?tab=models", titleKey: "models.tab.models", icon: Boxes },
      { href: "/models/image?tab=playground", titleKey: "models.tab.playground", icon: FlaskConical },
      { href: "/models/image?tab=presets", titleKey: "models.tab.presetsImage", icon: Sparkles, disabled: true },
    ],
  },
  {
    titleKey: "sidebar.models.voice",
    icon: Mic,
    items: [
      { href: "/models/voice?tab=models", titleKey: "models.tab.models", icon: Boxes },
      { href: "/models/voice?tab=playground", titleKey: "models.tab.playground", icon: FlaskConical },
      { href: "/models/voice?tab=voices", titleKey: "models.tab.voices", icon: AudioWaveform, disabled: true },
    ],
  },
  {
    titleKey: "sidebar.models.threeD",
    icon: Box,
    items: [
      { href: "/models/3d?tab=models", titleKey: "models.tab.models", icon: Boxes },
      { href: "/models/3d?tab=playground", titleKey: "models.tab.playground", icon: FlaskConical },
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

  // ─── Account-level (always visible, flat) ───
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
