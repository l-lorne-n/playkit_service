"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { useTranslations } from "next-intl"
import {
  useCommandPaletteExtras,
  type PaletteItem,
} from "./command-palette"

/**
 * Mounts a small set of global quick-create actions into the Cmd+K palette.
 * Lives inside CommandPaletteProvider; renders nothing.
 *
 * Each action navigates with a `#create` (or similar) hash that the target
 * page's client component reads to open its create dialog. This way the user
 * can search "new api token" / "新建令牌" and land directly in the right flow.
 */
export function PaletteGlobalActions() {
  const router = useRouter()
  const t = useTranslations("dashboard.shell.palette.actions")

  const items = React.useMemo<PaletteItem[]>(
    () => [
      {
        id: "action:tokens.create",
        label: t("newApiToken"),
        group: t("group"),
        kind: "action",
        keywords: [
          "new",
          "create",
          "api",
          "token",
          "key",
          "新建",
          "创建",
          "令牌",
          "密钥",
          "api密钥",
        ],
        onSelect: () => router.push("/tokens#create"),
      },
    ],
    [router, t],
  )

  useCommandPaletteExtras("global-actions", items)
  return null
}
