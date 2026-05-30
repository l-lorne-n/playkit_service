"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { useTranslations } from "next-intl"
import {
  useCommandPaletteExtras,
  type PaletteItem,
} from "@/components/dashboard-shell/command-palette"
import { useScrollToHash } from "@/components/dashboard-shell/use-scroll-to-hash"
import type { AuthBundle } from "../_types"
import { ChannelPicker } from "../../_lib/no-channel"
import { BasicsCard } from "./basics-card"
import { TokensTable } from "./tokens-table"
import { SteamCard } from "./steam-card"

type Props = {
  bundle: AuthBundle
  channels: { id: string; name: string; channelType: string | null }[]
}

export function AuthPageClient({ bundle, channels }: Props) {
  const tShell = useTranslations("dashboard.shell.sidebar")
  const router = useRouter()

  useScrollToHash()

  const paletteItems = React.useMemo<PaletteItem[]>(() => {
    const group = tShell("configure.auth")
    const parentPath = [tShell("group.configure"), tShell("configure.auth")]
    const mk = (
      slug: string,
      label: string,
      keywords: string[],
    ): PaletteItem => ({
      id: `nav:/configure/auth#${slug}`,
      label,
      group,
      parentPath,
      kind: "navigate",
      keywords,
      onSelect: () => router.push(`/configure/auth#${slug}`),
    })
    return [
      mk("basics", "Basics", [
        "basics",
        "game id",
        "project",
        "name",
        "基础",
        "游戏 id",
        "项目",
      ]),
      mk("server-keys", "Server tokens", [
        "server key",
        "server token",
        "token",
        "api key",
        "developer token",
        "服务端密钥",
        "令牌",
        "密钥",
      ]),
      mk("steam", "Steam auth", [
        "steam",
        "auth",
        "appid",
        "web api key",
        "steam登录",
      ]),
    ]
  }, [router, tShell])

  // palette registration: surface Auth sub-sections in Cmd+K
  useCommandPaletteExtras("configure-auth", paletteItems)

  return (
    <div className="space-y-4">
      <ChannelPicker channels={channels} currentChannelId={bundle.channelId} />

      <BasicsCard bundle={bundle} />

      <TokensTable bundle={bundle} />

      <SteamCard bundle={bundle} />
    </div>
  )
}
