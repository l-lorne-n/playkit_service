import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { requireDashboardAccess } from "@/utils/require-dashboard-access"
import { getTitlesWithAccessibleGames } from "@playkit/db"
import { getOwnerContext } from "@/utils/owner"
import { buildScopeUrl, resolveScope } from "@/lib/dashboard/scope"
import { StorageBrowserSection } from "@/components/storage-browser-section"
import { NoBuildState } from "../../monetize/_lib/no-channel"

export const metadata: Metadata = { title: "Storage · PlayKit" }
export const dynamic = "force-dynamic"

export default async function StoragePage({
  searchParams,
}: {
  searchParams: Promise<{ title?: string; channel?: string }>
}) {
  await requireDashboardAccess()

  const params = await searchParams
  const { ownerId, userId, orgRole, isOrganization } = await getOwnerContext()
  const viewMode = !isOrganization || orgRole === "org:admin" ? "all" : "my"
  const titles = await getTitlesWithAccessibleGames(ownerId, userId, viewMode).catch(() => [])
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
      redirect(buildScopeUrl("/dev/storage", resolved))
    }
  }

  if (!resolved?.channelId) {
    return <NoBuildState />
  }

  return (
    <div className="container max-w-5xl py-8 space-y-6">
      <StorageBrowserSection gameId={resolved.channelId} />
    </div>
  )
}
