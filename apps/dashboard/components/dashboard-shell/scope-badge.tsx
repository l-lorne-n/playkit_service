"use client"

import { useTranslations } from "next-intl"
import { Badge, cn } from "@playkit/ui"
import { FolderKanban, Package } from "lucide-react"

export type ScopeKind = "title" | "channel"

export function ScopeBadge({
  scope,
  className,
}: {
  scope: ScopeKind
  className?: string
}) {
  const t = useTranslations("dashboard.scope")
  const Icon = scope === "title" ? FolderKanban : Package
  const label = scope === "title" ? t("titleBadge") : t("channelBadge")

  return (
    <Badge
      variant="outline"
      className={cn(
        "gap-1 px-2 py-0 text-[11px] font-medium",
        scope === "title"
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
