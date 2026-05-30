import type { Metadata } from "next"
import { requirePlatformRole } from "@playkit/auth/server"
import { loadAuthView } from "./_loaders"
import { AuthPageClient } from "./_components/auth-page-client"
import { NoBuildState } from "../_lib/no-channel"

export const metadata: Metadata = {
  title: "Keys & Auth · PlayKit",
}
export const dynamic = "force-dynamic"

type SearchParams = { channel?: string }

export default async function AuthPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>
}) {
  await requirePlatformRole([
    "developer",
    "maintainer",
    "administrator",
    "super_admin",
    "creator",
  ])

  const { channel } = await searchParams
  const view = await loadAuthView(channel ?? null)

  if (view.kind === "no-channel") {
    return <NoBuildState />
  }

  return <AuthPageClient bundle={view.bundle} channels={view.channels} />
}
