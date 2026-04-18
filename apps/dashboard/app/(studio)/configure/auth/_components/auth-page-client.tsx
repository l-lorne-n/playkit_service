"use client"

import * as React from "react"
import type { AuthBundle } from "../_types"
import { BuildPicker } from "../../_lib/no-build"
import { BasicsCard } from "./basics-card"
import { TokensTable } from "./tokens-table"
import { SteamCard } from "./steam-card"

type Props = {
  bundle: AuthBundle
  builds: { id: string; name: string; channelType: string | null }[]
}

export function AuthPageClient({ bundle, builds }: Props) {
  return (
    <div className="space-y-4">
      <BuildPicker builds={builds} currentBuildId={bundle.buildId} />

      <BasicsCard bundle={bundle} />

      <TokensTable bundle={bundle} />

      <SteamCard bundle={bundle} />
    </div>
  )
}
