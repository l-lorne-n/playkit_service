"use client"

import { useTranslations } from "next-intl"
import { Eye, Info } from "lucide-react"
import type { GameRole } from "@playkit/db"

interface Props {
  /** User's role on the active game; null = no row. */
  gameRole: GameRole | null
  /** True if user is org:admin without a game_members row. */
  adminOverride: boolean
}

/**
 * Read-only hint shown above forms on game-scoped configuration pages. Makes
 * the "why is this disabled" answer visible without users having to hover
 * every button.
 *
 * Renders nothing for owner / editor / org admin (with row). Renders
 * informational chip when admin-override is active (you _can_ edit but you
 * weren't invited). Renders blocking banner for viewer.
 */
export function RoleHintBanner({ gameRole, adminOverride }: Props) {
  const t = useTranslations("dashboard.shell.roleHint")

  if (gameRole === "owner" || gameRole === "editor") return null

  if (adminOverride) {
    return (
      <div className="flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50/60 px-3 py-2 text-[12px] text-amber-900 dark:border-amber-700/50 dark:bg-amber-950/30 dark:text-amber-200">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        <div className="flex-1">
          <div className="font-medium">{t("adminOverride.title")}</div>
          <div className="text-amber-700 dark:text-amber-300/80">
            {t("adminOverride.body")}
          </div>
        </div>
      </div>
    )
  }

  // viewer or no membership for a non-admin → hard read-only
  return (
    <div className="flex items-start gap-2 rounded-md border bg-muted/50 px-3 py-2 text-[12px] text-muted-foreground">
      <Eye className="mt-0.5 h-3.5 w-3.5 shrink-0" />
      <div className="flex-1">
        <div className="font-medium text-foreground">{t("viewer.title")}</div>
        <div>{t("viewer.body")}</div>
      </div>
    </div>
  )
}
