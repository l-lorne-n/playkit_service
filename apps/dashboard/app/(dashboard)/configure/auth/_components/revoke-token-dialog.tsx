"use client"

import * as React from "react"
import { useTranslations } from "next-intl"
import { ConfirmDialog } from "@playkit/console/components"
import type { DeveloperTokenRow } from "../_types"
import { revokeTokenAction } from "../_actions"

/**
 * 撤销 Developer Token（软删除）。
 *
 * 不支持回滚：一旦撤销，外部调用会立即拒绝；需要继续使用只能新建。
 */
export function RevokeTokenDialog({
  channelId,
  token,
  open,
  onOpenChange,
}: {
  channelId: string
  token: DeveloperTokenRow
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const t = useTranslations("dashboard.configure.auth.tokens.revoke")

  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      title={t("title")}
      description={
        <div className="space-y-2">
          <p>{t("description")}</p>
          <code className="block break-all rounded bg-muted px-2 py-1 font-mono text-xs">
            {token.name ?? t("unnamed")} · {token.id.slice(0, 14)}…
          </code>
        </div>
      }
      confirmLabel={t("confirm")}
      cancelLabel={t("cancel")}
      variant="destructive"
      successToast={t("success")}
      action={() => revokeTokenAction({ channelId, tokenId: token.id })}
    />
  )
}
