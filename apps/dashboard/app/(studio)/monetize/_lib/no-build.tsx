"use client"

import * as React from "react"
import { useTranslations } from "next-intl"
import { EmptyState } from "@playkit/console/components"
import { PackageOpen } from "lucide-react"
import { Button } from "@playkit/ui"
import Link from "next/link"

/**
 * 当前 owner 尚无任何 Build 时展示的空状态。monetize 域所有页面共用。
 */
export function NoBuildState() {
  const t = useTranslations("studio.monetize.shared")
  return (
    <EmptyState
      icon={<PackageOpen className="h-8 w-8" />}
      title={t("noBuildTitle")}
      description={t("noBuildDescription")}
      action={
        <Button asChild size="sm">
          <Link href="/new">{t("createBuild")}</Link>
        </Button>
      }
    />
  )
}

/**
 * 顶部 "当前 Build" 指示条。显示 Build 名称、channel、状态。
 */
export function BuildPicker({
  builds,
  currentBuildId,
}: {
  builds: { id: string; name: string; channelType: string | null }[]
  currentBuildId: string
}) {
  const t = useTranslations("studio.monetize.shared")
  const current = builds.find((b) => b.id === currentBuildId)
  if (!current) return null
  const channel = current.channelType ?? "standalone"
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border bg-muted/30 px-3 py-2 text-sm">
      <div className="flex items-center gap-2">
        <PackageOpen className="h-4 w-4 text-muted-foreground" />
        <span className="text-muted-foreground">{t("currentBuild")}</span>
        <span className="font-medium">{current.name}</span>
        <span className="rounded bg-muted px-1.5 py-0.5 text-xs uppercase text-muted-foreground">
          {channel}
        </span>
      </div>
      {builds.length > 1 ? (
        <div className="flex items-center gap-1 text-xs text-muted-foreground">
          <span>{t("switchHint")}</span>
        </div>
      ) : null}
    </div>
  )
}
