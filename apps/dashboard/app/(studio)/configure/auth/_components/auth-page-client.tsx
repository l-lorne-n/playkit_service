"use client"

import * as React from "react"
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
  return (
    <div className="space-y-4">
      <ChannelPicker channels={channels} currentChannelId={bundle.channelId} />

      <BasicsCard bundle={bundle} />

      <TokensTable bundle={bundle} />

      <SteamCard bundle={bundle} />
    </div>
  )
}
