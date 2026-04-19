"use client"

import { useTranslations } from "next-intl"
import { Badge, cn } from "@playkit/ui"
import { FolderKanban, Package } from "lucide-react"

/**
 * ScopeBadge — a tiny visual primitive that labels a configuration panel
 * with the scope it belongs to.
 *
 *  - `project` → 项目级 / Project-level (teal, persists across builds)
 *  - `build`   → 发行版级 / Build-level (amber, per-build overrides)
 *
 * Palette intentionally contrasts: teal vs amber keeps the two scopes easy
 * to distinguish at a glance in dense settings pages.
 */
export type ScopeKind = "project" | "build"

export function ScopeBadge({
  scope,
  className,
}: {
  scope: ScopeKind
  className?: string
}) {
  const t = useTranslations("dashboard.scope")
  const Icon = scope === "project" ? FolderKanban : Package
  const label = scope === "project" ? t("projectBadge") : t("buildBadge")

  return (
    <Badge
      variant="outline"
      className={cn(
        "gap-1 px-2 py-0 text-[11px] font-medium",
        scope === "project"
          ? "border-teal-500/40 bg-teal-500/10 text-teal-700 dark:text-teal-300"
          : "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300",
        className,
      )}
    >
      <Icon className="h-3 w-3" />
      {label}
    </Badge>
  )
}
