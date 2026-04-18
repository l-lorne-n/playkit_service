import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { requireRole } from "@playkit/auth/server"
import { getTitlesWithGamesByOwner } from "@playkit/db"
import { loadStudioBootstrap } from "./_loaders"
import { StudioClient } from "./_components/studio-client"
import { buildScopeUrl, resolveScope } from "@/lib/studio/scope"

export const metadata: Metadata = { title: "AI Studio · PlayKit" }
export const dynamic = "force-dynamic"

type SearchParams = {
  model?: string
  mode?: string
  build?: string
  project?: string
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

  // Resolve Project+Build scope against the user's actual titles/games.
  // If the URL is missing or stale, 307 to a canonical URL so the rest of
  // the shell (and any deep-link) sees a consistent scope. Avoids "no build
  // selected" empty-run paths downstream.
  const titles = await getTitlesWithGamesByOwner(userId).catch(() => [])
  const projects = titles.map((t) => ({
    id: t.id,
    builds: (t.games ?? []).map((g) => ({ id: g.id })),
  }))
  const resolved = resolveScope(projects, {
    projectId: params.project,
    buildId: params.build,
  })

  if (resolved) {
    const needsRedirect =
      resolved.projectId !== params.project ||
      (resolved.buildId ?? undefined) !== params.build
    if (needsRedirect) {
      const extras: Record<string, string> = {}
      if (params.model) extras.model = params.model
      if (params.mode) extras.mode = params.mode
      if (params.capability) extras.capability = params.capability
      redirect(buildScopeUrl("/ai", resolved, extras))
    }
  }

  const bootstrap = await loadStudioBootstrap({
    userId,
    role: userRole,
    searchBuildId: params.build ?? resolved?.buildId ?? null,
    searchModel: params.model ?? null,
    searchMode: params.mode ?? null,
  })

  return <StudioClient bootstrap={bootstrap} />
}
