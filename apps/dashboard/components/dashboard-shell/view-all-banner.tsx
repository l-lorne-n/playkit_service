"use client"

import * as React from "react"
import { useTransition } from "react"
import { useTranslations } from "next-intl"
import { AlertTriangle, X } from "lucide-react"
import { Button } from "@playkit/ui"
import { setGameViewModeAction } from "./view-mode-actions"

interface Props {
  gameCount: number
}

/**
 * Banner shown to org admins who have switched to "View all org games" mode.
 * Acts as a constant reminder they're elevated beyond their game_members
 * rows. Clicking the X switches back to "my" mode.
 */
export function ViewAllBanner({ gameCount }: Props) {
  const t = useTranslations("dashboard.shell.viewAll")
  const [pending, startTransition] = useTransition()

  const onExit = () => {
    startTransition(async () => {
      await setGameViewModeAction("my")
    })
  }

  return (
    <div className="flex items-center gap-2 border-b border-amber-200/60 bg-amber-50/80 px-3 py-1.5 text-[12px] text-amber-900 dark:border-amber-700/60 dark:bg-amber-950/40 dark:text-amber-200">
      <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
      <span className="flex-1 truncate">
        {t("banner", { count: gameCount })}
      </span>
      <Button
        variant="ghost"
        size="sm"
        onClick={onExit}
        disabled={pending}
        className="h-6 gap-1 px-1.5 text-[11px] text-amber-900 hover:bg-amber-100 hover:text-amber-900 dark:text-amber-200 dark:hover:bg-amber-900/40"
      >
        <X className="h-3 w-3" />
        {t("exit")}
      </Button>
    </div>
  )
}
