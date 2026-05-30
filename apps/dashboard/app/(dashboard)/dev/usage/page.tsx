import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { requirePlatformRole } from "@playkit/auth/server"
import { getTitlesWithGamesByOwner } from "@playkit/db"
import { getOwnerContext } from "@/utils/owner"
import { buildScopeUrl, resolveScope } from "@/lib/dashboard/scope"
import { MicrobackendUsageSection } from "@/components/microbackend-usage-section"
import { NoBuildState } from "../../monetize/_lib/no-channel"

export const metadata: Metadata = { title: "Usage · PlayKit" }
export const dynamic = "force-dynamic"

export default async function UsagePage({
  searchParams,
}: {
  searchParams: Promise<{ title?: string; channel?: string }>
}) {
  await requirePlatformRole([
    "developer",
    "maintainer",
    "administrator",
    "super_admin",
    "creator",
  ])

  const params = await searchParams
  const { ownerId } = await getOwnerContext()
  const titles = await getTitlesWithGamesByOwner(ownerId).catch(() => [])
  const titleOptions = titles.map((t) => ({
    id: t.id,
    channels: (t.games ?? []).map((g) => ({ id: g.id })),
  }))
  const resolved = resolveScope(titleOptions, {
    titleId: params.title,
    channelId: params.channel,
  })

  if (resolved) {
    const needsRedirect =
      resolved.titleId !== params.title ||
      (resolved.channelId ?? undefined) !== params.channel
    if (needsRedirect) {
      redirect(buildScopeUrl("/dev/usage", resolved))
    }
  }

  if (!resolved?.channelId) {
    return <NoBuildState />
  }

  return (
    <div className="container max-w-5xl py-8 space-y-6">
      <MicrobackendUsageSection gameId={resolved.channelId} />
    </div>
  )
}
