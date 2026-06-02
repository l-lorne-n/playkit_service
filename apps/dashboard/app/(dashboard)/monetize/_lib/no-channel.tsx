"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { useTranslations } from "next-intl"
import { EmptyState } from "@playkit/console/components"
import { PackageOpen } from "lucide-react"
import { Button } from "@playkit/ui"
import { buildScopeUrl } from "@/lib/dashboard/scope"
import {
  CreateTitleDialog,
  type CreatedTitle,
} from "@/components/dashboard-shell/create-title-dialog"

/**
 * 当前 owner 尚无任何 Channel 时展示的空状态。monetize 域所有页面共用。
 * 首个作品尚不存在，这里开的是"新建作品"弹窗（会连带创建第一个渠道）。
 */
export function NoBuildState() {
  const t = useTranslations("dashboard.monetize.shared")
  const router = useRouter()
  const [open, setOpen] = React.useState(false)

  const handleCreated = React.useCallback(
    (result: CreatedTitle) => {
      router.replace(
        buildScopeUrl("/", {
          titleId: result.title.id,
          channelId: result.game.id,
        }),
      )
      router.refresh()
    },
    [router],
  )

  return (
    <>
      <EmptyState
        icon={<PackageOpen className="h-8 w-8" />}
        title={t("noChannelTitle")}
        description={t("noChannelDescription")}
        action={
          <Button size="sm" onClick={() => setOpen(true)}>
            {t("createChannel")}
          </Button>
        }
      />
      <CreateTitleDialog
        open={open}
        onOpenChange={setOpen}
        onCreated={handleCreated}
      />
    </>
  )
}

/**
 * 顶部 "当前 Channel" 指示条。显示 Channel 名称、channel type、状态。
 */
export function ChannelPicker({
  channels,
  currentChannelId,
}: {
  channels: { id: string; name: string; channelType: string | null }[]
  currentChannelId: string
}) {
  const t = useTranslations("dashboard.monetize.shared")
  const current = channels.find((b) => b.id === currentChannelId)
  if (!current) return null
  const channel = current.channelType ?? "standalone"
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border bg-muted/30 px-3 py-2 text-sm">
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <PackageOpen className="h-4 w-4 shrink-0 text-muted-foreground" />
        <span className="shrink-0 text-muted-foreground">{t("currentChannel")}</span>
        <span className="min-w-0 flex-1 truncate font-medium">{current.name}</span>
        <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 text-xs uppercase text-muted-foreground">
          {channel}
        </span>
      </div>
      {channels.length > 1 ? (
        <div className="flex items-center gap-1 text-xs text-muted-foreground">
          <span>{t("switchHint")}</span>
        </div>
      ) : null}
    </div>
  )
}
