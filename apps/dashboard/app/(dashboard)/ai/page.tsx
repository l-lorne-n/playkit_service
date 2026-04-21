import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { requireRole } from "@playkit/auth/server"
import { getTitlesWithGamesByOwner } from "@playkit/db"
import { loadStudioBootstrap } from "./_loaders"
import { AiStudioClient } from "./_components/ai-studio-client"
import { buildScopeUrl, resolveScope } from "@/lib/dashboard/scope"

export const metadata: Metadata = { title: "AI Studio · PlayKit" }
export const dynamic = "force-dynamic"

type SearchParams = {
  model?: string
  mode?: string
  compare?: string
  channel?: string
  title?: string
  capability?: string
}

export default async function AIStudioPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>
}) {
  const { userId, userRole } = await requireRole([
    "developer",
    "maintainer",
    "administrator",
    "super_admin",
    "creator",
  ])

  const params = await searchParams

  // Resolve Title+Channel scope against the user's actual titles/games.
  // If the URL is missing or stale, 307 to a canonical URL so the rest of
  // the shell (and any deep-link) sees a consistent scope. Avoids "no channel
  // selected" empty-run paths downstream.
  const titles = await getTitlesWithGamesByOwner(userId).catch(() => [])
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
      const extras: Record<string, string> = {}
      if (params.model) extras.model = params.model
      // Backward compat: old ?mode=compare -> ?compare=1
      if (params.compare === "1" || params.mode === "compare") extras.compare = "1"
      if (params.capability) extras.capability = params.capability
      redirect(buildScopeUrl("/ai", resolved, extras))
    }
  }

  // Backward compat: old ?mode=compare maps to compare=true
  const isCompare = params.compare === "1" || params.mode === "compare"

  const bootstrap = await loadStudioBootstrap({
    userId,
    role: userRole,
    searchChannelId: params.channel ?? resolved?.channelId ?? null,
    searchModel: params.model ?? null,
    searchCompare: isCompare,
  })

  return <AiStudioClient bootstrap={bootstrap} />
}
