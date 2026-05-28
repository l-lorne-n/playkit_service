"use client"

import * as React from "react"
import { useSearchParams } from "next/navigation"
import { useTranslations } from "next-intl"
import { Crown, Edit3, Eye, ShieldCheck } from "lucide-react"
import { cn } from "@playkit/ui"
import type { GameRole } from "@playkit/db"

interface RoleResponse {
  gameRole: GameRole | null
  adminOverride: boolean
}

interface Props {
  /** Current user's role on the active game; null = no row (admin override or no game). */
  gameRole: GameRole | null
  /** True when the user is org:admin viewing a game without an explicit membership row. */
  adminOverride: boolean
}

/**
 * Self-contained header badge. Reads `?channel=` from the URL and fetches
 * the user's effective role on that game via `/api/games/{id}/my-role`.
 * Lives in the shell so we don't have to plumb gameRole into every page.
 */
export function HeaderRoleBadge() {
  const searchParams = useSearchParams()
  const channelId = searchParams?.get("channel") ?? null
  const [data, setData] = React.useState<RoleResponse | null>(null)

  React.useEffect(() => {
    if (!channelId) {
      setData(null)
      return
    }
    let cancelled = false
    void fetch(`/api/games/${channelId}/my-role`, { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((body: RoleResponse | null) => {
        if (!cancelled) setData(body)
      })
      .catch(() => {
        if (!cancelled) setData(null)
      })
    return () => {
      cancelled = true
    }
  }, [channelId])

  if (!channelId || !data) return null
  return <RoleBadge gameRole={data.gameRole} adminOverride={data.adminOverride} />
}

/**
 * Compact badge shown in the header next to TitleChannelSwitcher. Tells the
 * user at a glance: "I'm an Editor on this game" or "I'm browsing via admin
 * override" — reduces the "why is this button disabled" cognitive load.
 *
 * Renders nothing when there's no active game (no channel selected).
 */
export function RoleBadge({ gameRole, adminOverride }: Props) {
  const t = useTranslations("dashboard.shell.roleBadge")

  if (adminOverride) {
    return (
      <span
        className="ml-2 hidden items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-700 sm:inline-flex dark:border-amber-700/50 dark:bg-amber-950/40 dark:text-amber-300"
        title={t("adminOverrideHint")}
      >
        <ShieldCheck className="h-3 w-3" />
        {t("adminOverride")}
      </span>
    )
  }

  if (!gameRole) return null

  const config: Record<
    GameRole,
    { icon: typeof Crown; classes: string; label: string }
  > = {
    owner: {
      icon: Crown,
      classes:
        "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-700/50 dark:bg-amber-950/40 dark:text-amber-300",
      label: t("owner"),
    },
    editor: {
      icon: Edit3,
      classes:
        "border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-700/50 dark:bg-blue-950/40 dark:text-blue-300",
      label: t("editor"),
    },
    viewer: {
      icon: Eye,
      classes:
        "border-muted bg-muted/50 text-muted-foreground",
      label: t("viewer"),
    },
  }

  const cfg = config[gameRole]
  const Icon = cfg.icon

  return (
    <span
      className={cn(
        "ml-2 hidden items-center gap-1 rounded-full border px-1.5 py-0.5 text-[10px] font-medium sm:inline-flex",
        cfg.classes,
      )}
    >
      <Icon className="h-3 w-3" />
      {cfg.label}
    </span>
  )
}
