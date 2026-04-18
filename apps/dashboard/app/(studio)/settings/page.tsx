import type { Metadata } from "next"
import { requireRole } from "@playkit/auth/server"
import { loadSettingsView } from "./_loaders"
import { SettingsPageClient } from "./_components/settings-page-client"
import { NoBuildState } from "../configure/_lib/no-channel"

export const metadata: Metadata = {
  title: "Settings · PlayKit Studio",
}
export const dynamic = "force-dynamic"

type SearchParams = { channel?: string }

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>
}) {
  await requireRole([
    "developer",
    "maintainer",
    "administrator",
    "super_admin",
    "creator",
  ])

  const { channel } = await searchParams
  const view = await loadSettingsView(channel ?? null)

  if (view.kind === "no-channel") {
    return <NoBuildState />
  }

  return <SettingsPageClient bundle={view.bundle} channels={view.channels} />
}
