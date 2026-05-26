import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { requireRole } from "@playkit/auth/server"
import { getTitlesWithGamesByOwner } from "@playkit/db"
import { loadStudioBootstrap } from "./_loaders"
import { AiStudioClient } from "./_components/ai-studio-client"
import { buildScopeUrl, resolveScope } from "@/lib/dashboard/scope"
import { getOwnerContext } from "@/utils/owner"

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

  // Resolve Title+Channel scope against the active owner's titles/games.
  // MUST use ownerId (org_xxx in org context, user_xxx in personal context) —
  // the layout's TitleChannelSwitcher uses ownerId too, and fetching with
  // a different id here desyncs the two resolveScope calls and creates a
  // title/channel ping-pong redirect loop for users in an org.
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
